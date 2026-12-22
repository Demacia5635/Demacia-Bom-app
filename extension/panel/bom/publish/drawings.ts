/**
 * Drawings on Publish BOM (#40, local/WO_FILES.md): for each made (Regular)
 * part, the Drawing tab in its Onshape document whose name holds the part's
 * Catalog No. (else its name) is exported to PDF (all sheets) when it changed
 * since the last export (its microversion), and sent to the server (which
 * builds the tab's link from the part record, and makes the part's earlier
 * drawings pending: the file states step then asks about them). A failure is
 * a problem line, never a stop.
 *
 * Built ahead of what it needs (Monitor, 2026-12-21): the export goes through
 * Onshape's translation API, which the frozen 6.0.0 shell refuses
 * (NOT_ALLOWED). That refusal switches drawings off for the rest of the
 * session with one note, so this turns on by itself once the shell (or the
 * server, the user's choice) can export. The server's routes come in through
 * `DrawingsApi`.
 */
import type AssemblyBomRow from "../models/assemblyBomRow";
import { isBoughtRow } from "../rows/partType";

/** A tab of an Onshape document, as GET documents/.../elements lists it. */
export interface DocumentElement {
  id: string;
  name: string;
  elementType?: string;
  microversionId?: string;
}

/** Serv's routes: the microversion each part's drawing was last exported at, and saving a new export. */
export interface DrawingsApi {
  lastExports(partIDs: string[]): Promise<Record<string, string>>;
  saveDrawing(partID: string, pdf: Blob, drawing: { elementId: string; microversion: string; tabName: string }): Promise<void>;
}

/** What the export needs from Onshape (onshapeDirect in the panel, stand-ins in tests). */
export interface DrawingSources {
  listElements(documentID: string, workspaceID: string): Promise<DocumentElement[]>;
  exportPdf(documentID: string, workspaceID: string, elementID: string): Promise<Blob>;
}

/** Compared ignoring case, spaces and dashes' look-alikes. */
const norm = (s: unknown) => String(s ?? "").toLowerCase().replace(/[\s_]+/g, "").replace(/[‐-―−]/g, "-");

/**
 * The part's Drawing tab: the one whose name contains its Catalog No.; else
 * its name (when it has a real one, not "Part 3"). An exact name match wins
 * over one that only contains it. null when there's none.
 */
export function findDrawingTab(elements: DocumentElement[], part: Pick<AssemblyBomRow, "catalogNumber" | "name">): DocumentElement | null {
  const drawings = elements.filter((e) => String(e.elementType ?? "").toUpperCase() === "DRAWING");
  const pick = (needle: string) => {
    if (!needle) return null;
    const hits = drawings.filter((d) => norm(d.name).includes(needle));
    return hits.find((d) => norm(d.name) === needle) ?? hits[0] ?? null;
  };
  const byNumber = pick(norm(part.catalogNumber));
  if (byNumber) return byNumber;
  const name = String(part.name ?? "").trim();
  return /^part \d+$/i.test(name) ? null : pick(norm(name));
}

/**
 * Why drawings can't be done at all this session, from an error (null: just
 * this part failed): the shell refused the export (this extension can't
 * export, NOT_ALLOWED), or the server has no production files folder set
 * (503 FILES_NOT_CONFIGURED, Sec). Either would fail every drawing on every
 * publish, so drawings stop for the session with one console note.
 */
export type DrawingsOff = "extension" | "server";
const offReason = (err: unknown): DrawingsOff | null => {
  const code = (err as { code?: unknown })?.code;
  return code === "NOT_ALLOWED" ? "extension" : code === "FILES_NOT_CONFIGURED" ? "server" : null;
};

/** Switched off for the session (and why) once an export or upload can't work at all. */
let off: DrawingsOff | null = null;
export const drawingExportsUnavailable = () => off !== null;
/** For tests. */
export function resetDrawingExports(): void {
  off = null;
}

export interface DrawingRunResult {
  exported: number;
  /** One line per failed part ("Couldn't export the drawing of ..."). */
  problems: string[];
  /** Drawings can't be done this session: said once, with why (`off`). */
  unavailable: boolean;
  off?: DrawingsOff;
}

/**
 * Exports the drawings of `parts` (made parts, in a workspace) that changed
 * since their last export. `onStep(part)` as each starts; `failed(name, error)`
 * words a problem line. Never throws.
 */
export async function exportChangedDrawings(
  parts: AssemblyBomRow[],
  deps: { api: DrawingsApi; sources: DrawingSources; recordIdOf: (row: AssemblyBomRow) => string; onStep?: (row: AssemblyBomRow) => void; failed: (name: string, error: string) => string }
): Promise<DrawingRunResult> {
  const result: DrawingRunResult = { exported: 0, problems: [], unavailable: off !== null };
  if (off) return result;
  const made = parts.filter((p) => !p.isAssembly && !isBoughtRow(p) && !p.insideBought && p.wvmType === "w" && p.documentID && p.wvmID);
  if (made.length === 0) return result;

  let last: Record<string, string>;
  try {
    last = await deps.api.lastExports(made.map(deps.recordIdOf));
  } catch (err) {
    const reason = offReason(err);
    if (reason) {
      off = reason;
      return { ...result, unavailable: true, off: reason };
    }
    result.problems.push(deps.failed("", String((err as Error)?.message || err)));
    return result;
  }

  // Each document's tabs, read once.
  const tabs = new Map<string, Promise<DocumentElement[]>>();
  const tabsOf = (p: AssemblyBomRow) => {
    const key = `${p.documentID}/${p.wvmID}`;
    if (!tabs.has(key)) tabs.set(key, deps.sources.listElements(p.documentID, p.wvmID));
    return tabs.get(key)!;
  };

  for (const part of made) {
    const name = String(part.name ?? "");
    try {
      const tab = findDrawingTab(await tabsOf(part), part);
      if (!tab) continue;
      const id = deps.recordIdOf(part);
      const microversion = tab.microversionId ?? "";
      if (!/^[0-9a-f]{24}$/.test(microversion)) continue; // no version to record it by (the server needs one)
      if (last[id] === microversion) continue; // unchanged since its last export
      deps.onStep?.(part);
      const pdf = await deps.sources.exportPdf(part.documentID, part.wvmID, tab.id);
      await deps.api.saveDrawing(id, pdf, { elementId: tab.id, microversion, tabName: tab.name });
      result.exported++;
    } catch (err) {
      const reason = offReason(err);
      if (reason) {
        off = reason;
        result.unavailable = true;
        result.off = reason;
        return result;
      }
      result.problems.push(deps.failed(name, String((err as Error)?.message || err)));
    }
  }
  return result;
}
