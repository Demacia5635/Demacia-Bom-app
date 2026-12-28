/**
 * Work-order files (#40; server/API.md "Work-order files and drawings"):
 * G-code and pictures on a work-order line, drawings (PDF) on the part.
 *
 * Security review (phase 5), for the downloads:
 * - a file is fetched with the session (never a plain link), into a blob of
 *   the type the server sent;
 * - only the three picture types are ever shown (<img>); everything else,
 *   G-code and drawings included, is only saved as a download (a.download).
 *   Nothing is opened in a tab or a frame, and PDFs are never shown inline;
 * - blob URLs are revoked once used.
 * Obsolete and trashed files have no download (the server answers 404
 * FILE_REMOVED anyway).
 */
import { ApiRequestError, authHeader, fetchFromApi, updatedByHeader } from "../../../shared/util/api/ApiService";
import { apiUrl } from "../../../src/util/backendHost";
import { adminFetch } from "../../auth/adminUnlock";

export type FileKind = "gcode" | "picture" | "drawing";
export type FileState = "current" | "pending" | "old" | "obsolete";

/** A file as the server lists it (publicFile in server/services/productionFiles). */
export interface ProductionFile {
  id: string;
  kind: FileKind;
  partID: string;
  workOrderID?: string;
  /** The uploader's file name (cleaned by the server): text only. */
  label: string;
  /** Its Drive name, e.g. "9901-1101 v3 Up to date.gcode". */
  name: string;
  mimeType: string;
  size: number;
  catalogNumber: string;
  revision?: number;
  /** The number in its folder name ("(2)" is 2), when the server sends it: pairs G-code with its picture. */
  seq?: number;
  state: FileState;
  /** Why it waits for a decision: "geometry", "revision", "leftBom" or "partGone". */
  pendingReason?: string;
  replacedBy?: string;
  /** Made obsolete (in Drive's trash): such a file never shows on the site. */
  trashedAt?: string;
  uploadedBy: string;
  createdAt: string;
  decidedBy?: string;
  decidedAt?: string;
  /** Drawings exported by the extension: the Onshape drawing tab. */
  onshapeURL?: string;
  /** A drawing's first page as a PNG, drawn by the server (shown like a picture); missing until drawn, or if it couldn't be. */
  previewId?: string;
  /** G-code made by Process (#59): the file it was made from (which became Old). */
  processedFrom?: string;
}

export interface WorkOrderFiles {
  files: ProductionFile[];
  drawings: ProductionFile[];
}

/** The server's limit (PRODUCTION_MAX_BYTES). */
export const MAX_FILE_BYTES = 20 * 1024 * 1024;
/** What each kind accepts (the server checks the bytes again). */
export const ACCEPT: Record<FileKind, string> = {
  gcode: ".gcode,.nc,.ngc,.tap,.txt,text/plain",
  picture: "image/png,image/jpeg,image/webp",
  drawing: "application/pdf,.pdf",
};
/** The only types ever shown in the page. */
const SHOWN_PICTURE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

/**
 * Where a file dropped on the files dialog goes: a PDF to Drawings, a PNG / JPEG / WebP to Pictures,
 * anything else to G-code. Only sorts the upload; the server still checks the bytes (BAD_FILE_TYPE).
 */
export function kindOfDropped(file: { name: string; type: string }): FileKind {
  const type = file.type.toLowerCase();
  const ext = /\.([a-z0-9]+)$/i.exec(file.name)?.[1]?.toLowerCase() ?? "";
  if (type === "application/pdf" || (!type && ext === "pdf")) return "drawing";
  if (SHOWN_PICTURE_TYPES.has(type) || (!type && ["png", "jpg", "jpeg", "webp"].includes(ext))) return "picture";
  return "gcode";
}

/** A line's title: "<Catalog No.> <name>", the name left out when it only repeats the number. */
export function lineTitle(catalogNumber?: string, name?: string): string {
  const number = (catalogNumber ?? "").trim();
  const label = (name ?? "").trim();
  if (!label || label.toLowerCase() === number.toLowerCase()) return number;
  return number ? `${number} ${label}` : label;
}

/** Has a download: not obsolete and not in the trash. */
export const downloadable = (file: ProductionFile) => file.state !== "obsolete" && !file.trashedAt;
/** Still in use on the line (counted, replaceable): not old, obsolete or trashed. */
export const isOpen = (file: ProductionFile) => (file.state === "current" || file.state === "pending") && !file.trashedAt;

export function loadWorkOrderFiles(workOrderID: string): Promise<WorkOrderFiles> {
  return fetchFromApi<WorkOrderFiles>(`/db/workOrder/id/${encodeURIComponent(workOrderID)}/files`);
}

/** Uploads one file as its raw bytes. `replaces`: a file on the same line (or the part's drawing) this one replaces. */
export function uploadFile(
  workOrderID: string,
  partID: string,
  kind: FileKind,
  file: File,
  replace?: { id: string; as: "old" | "obsolete" },
): Promise<ProductionFile> {
  const query = new URLSearchParams({ partID, kind, label: file.name });
  if (replace) {
    query.set("replaces", replace.id);
    query.set("replacedAs", replace.as);
  }
  return fetchFromApi<ProductionFile>(`/db/workOrder/id/${encodeURIComponent(workOrderID)}/files?${query}`, {
    method: "POST",
    headers: { "Content-Type": "application/octet-stream" },
    body: file,
  });
}

/** The file's bytes, with the session, as the type the server sent. Errors as ApiRequestError (e.g. 404 FILE_REMOVED). */
export async function fetchFileBlob(fileId: string): Promise<Blob> {
  const secret = import.meta.env.VITE_CLIENT_SECRET;
  if (!secret) throw new ApiRequestError("VITE_CLIENT_SECRET is missing from environment variables.", undefined, { code: "NO_SECRET" });
  let response: Response;
  try {
    response = await fetch(apiUrl(`/db/workOrder/files/${encodeURIComponent(fileId)}/content`), {
      headers: { "x-client-secret": secret, ...authHeader() },
      cache: "no-store",
    });
  } catch {
    throw new ApiRequestError("No answer from the server", undefined, { code: "NO_ANSWER" });
  }
  if (!response.ok) {
    let body: { code?: string; message?: string } = {};
    try {
      body = await response.json();
    } catch {
      /* not JSON */
    }
    throw new ApiRequestError(body.message || `Download failed (${response.status})`, response.status, { code: body.code });
  }
  const type = (response.headers.get("content-type") ?? "application/octet-stream").split(";")[0].trim().toLowerCase();
  return new Blob([await response.arrayBuffer()], { type });
}

/**
 * Whether a downloaded file may be shown as a picture: only PNG, JPEG or
 * WebP, by the type the server sent, which must also be the type the file's
 * record says (never by its name or extension).
 */
export const isShownPicture = (blob: Blob, file: Pick<ProductionFile, "mimeType">) =>
  SHOWN_PICTURE_TYPES.has(blob.type) && blob.type === String(file.mimeType ?? "").toLowerCase();

/** Saves a blob as a download, never opening it; its URL is revoked afterwards. */
export { saveBlob } from "../../../shared/util/api/ApiService";

/** The file name to save as: the server's own name for it (never the uploader's label). */
export const downloadName = (file: ProductionFile) => file.name || `${file.kind}-${file.id.slice(0, 8)}`;

/**
 * Whether Process (#59) may run on a file: G-code in use (Up to date or
 * waiting), not in the trash, and not already processed (the server refuses
 * the others too).
 */
export const canProcess = (file: ProductionFile) =>
  file.kind === "gcode" && (file.state === "current" || file.state === "pending") && !file.trashedAt && !file.processedFrom;

/**
 * Runs the production team's G-code processor on the server (#59). The answer
 * is the new file; the one processed becomes Old. Errors as ApiRequestError
 * (422 PROCESS_FAILED carries the processor's own words).
 */
export function processFile(workOrderID: string, fileId: string): Promise<ProductionFile> {
  return fetchFromApi<ProductionFile>(
    `/db/workOrder/id/${encodeURIComponent(workOrderID)}/files/${encodeURIComponent(fileId)}/process`,
    { method: "POST", headers: updatedByHeader() },
  );
}

/** Admin: make a file obsolete: it goes to Drive's trash and disappears from the site. */
export function trashFile(fileId: string): Promise<void> {
  return adminFetch<void>(`/admin/production-files/${encodeURIComponent(fileId)}/trash`, { method: "POST", headers: updatedByHeader() });
}

/** Obsolete means gone: an obsolete or trashed file never shows on the site (only the Activity log remembers it). */
export const isShownFile = (file: ProductionFile) => file.state !== "obsolete" && !file.trashedAt;

/**
 * The files of one line that the site shows: its G-code and pictures, and its
 * part's drawings, never obsolete ones (the dialog, the counts, the PDF).
 */
export function filesOfPart(all: WorkOrderFiles | null, partID: string | undefined) {
  const mine = (list: ProductionFile[] | undefined) => (partID ? (list ?? []).filter((f) => f.partID === partID && isShownFile(f)) : []);
  const files = mine(all?.files);
  return {
    gcode: files.filter((f) => f.kind === "gcode"),
    picture: files.filter((f) => f.kind === "picture"),
    drawing: mine(all?.drawings),
  };
}

/** A G-code file and its picture, side by side as in the CNC folder; either may be missing. */
export interface FilePair {
  key: string;
  gcode?: ProductionFile;
  picture?: ProductionFile;
}

/** In use (current / pending) or old: files pair only within one of these. */
const pairGroup = (f: ProductionFile) => (f.state === "old" ? 1 : 0);

/**
 * Pairs a line's G-code with its pictures: within in use / old and the same
 * revision, the first G-code uploaded with the first picture uploaded, and so
 * on (seq only breaks ties in upload time). Not by seq alone: a replaced
 * picture gets a new seq ("(2)") while its G-code keeps 1, and they still go
 * together. Unmatched files stand alone. In use first, then old; newest first.
 */
export function pairFiles(gcode: ProductionFile[], pictures: ProductionFile[]): FilePair[] {
  const keyed = (list: ProductionFile[]) => {
    const counts = new Map<string, number>();
    return [...list]
      .sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)) || (a.seq ?? 0) - (b.seq ?? 0))
      .map((f) => {
        const base = `${pairGroup(f)}|${Number.isInteger(f.revision) ? f.revision : "?"}`;
        const n = (counts.get(base) ?? 0) + 1;
        counts.set(base, n);
        return { f, key: `${base}|${n}` };
      });
  };
  const pairs = new Map<string, FilePair>();
  for (const { f, key } of keyed(gcode)) pairs.set(key, { key: f.id, gcode: f });
  for (const { f, key } of keyed(pictures)) {
    const pair = pairs.get(key);
    if (pair) pair.picture = f;
    else pairs.set(`${key}|${f.id}`, { key: f.id, picture: f });
  }
  const rank = (p: FilePair) => Math.min(...[p.gcode, p.picture].filter((f): f is ProductionFile => !!f).map(pairGroup));
  const newest = (p: FilePair) => [p.gcode?.createdAt, p.picture?.createdAt].map((d) => String(d ?? "")).sort().pop() ?? "";
  return [...pairs.values()].sort((a, b) => rank(a) - rank(b) || newest(b).localeCompare(newest(a)));
}

/** A line's counts for its Files button: open files, and how many wait for a decision. */
export function fileCounts(all: WorkOrderFiles | null, partID: string | undefined): { open: number; pending: number } {
  const { gcode, picture, drawing } = filesOfPart(all, partID);
  const every = [...gcode, ...picture, ...drawing];
  return { open: every.filter(isOpen).length, pending: every.filter((f) => f.state === "pending" && !f.trashedAt).length };
}
