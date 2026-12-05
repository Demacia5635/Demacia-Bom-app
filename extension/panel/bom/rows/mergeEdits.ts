/**
 * Refresh BOM keeps the user's edits: after the tree is reloaded from Onshape,
 * each edit (a cell that differs from what was loaded, changedFields vs
 * `loaded`) is put back on the fresh row with the same ID, so it stays
 * "modified" until Publish BOM. Conflicts are listed for the user:
 * - "gone": the item isn't in the assembly any more (the edit can't be kept);
 * - "changed": Onshape changed the same cell meanwhile. The user's value is
 *   kept by default; "Take Onshape's" (takeOnshape) puts Onshape's back.
 */
import type AssemblyBomRow from "../models/assemblyBomRow";
import { changedFields, fillCatalogNumberAfterEdit, fillCatalogNumberFromName, isFilledFromName, isLockedRow, retrackRow, sameValue } from "./rowRules";

export interface EditConflict {
  rowId: string;
  item: string;
  field: string;
  kind: "gone" | "changed";
  /** The user's value. */
  mine: unknown;
  /** Onshape's value now ("changed" only). */
  onshape?: unknown;
}

export interface MergeResult {
  rows: AssemblyBomRow[];
  /** How many edits were put back. */
  kept: number;
  conflicts: EditConflict[];
}

type Values = Record<string, unknown>;

/** The user's edits per row ID: field -> [their value, Onshape's value when they edited it]. */
type RowEdits = {
  item: string;
  fields: Map<string, { mine: unknown; was: unknown }>;
  /** The catalog number was filled from the name (its tooltip carries over). */
  fromName?: string;
};

function editsOf(rows: AssemblyBomRow[]): Map<string, RowEdits> {
  const edits = new Map<string, RowEdits>();
  for (const row of rows) {
    if (edits.has(row.id)) continue; // a shared sub-assembly's rows carry the same edits
    const fields = changedFields(row, row.loaded);
    if (fields.length === 0) continue;
    const values = row as unknown as Values;
    const loaded = (row.loaded ?? {}) as Values;
    edits.set(row.id, {
      item: String(row.name ?? ""),
      fields: new Map(fields.map((f) => [f, { mine: values[f], was: loaded[f] }])),
      ...(isFilledFromName(row) ? { fromName: row.catalogNumberFromName } : {}),
    });
  }
  return edits;
}

/** Whether there are edits that a refresh would have to keep. */
export function hasEdits(rows: AssemblyBomRow[]): boolean {
  return rows.some((r) => changedFields(r, r.loaded).length > 0);
}

/** `freshRows` (just reloaded) with the edits of `oldRows` put back; conflicts keep the user's value. */
export function mergeEdits(oldRows: AssemblyBomRow[], freshRows: AssemblyBomRow[]): MergeResult {
  const edits = editsOf(oldRows);
  const freshIds = new Set(freshRows.map((r) => r.id));
  const conflicts: EditConflict[] = [];
  let kept = 0;

  // What to set on each fresh row (the same for every row with that ID).
  const toApply = new Map<string, Values>();
  for (const [rowId, { item, fields, fromName }] of edits) {
    if (!freshIds.has(rowId)) {
      for (const [field, { mine }] of fields) conflicts.push({ rowId, item, field, kind: "gone", mine });
      continue;
    }
    const fresh = freshRows.find((r) => r.id === rowId)!;
    const nowLoaded = (fresh.loaded ?? {}) as Values;
    const patch: Values = {};
    for (const [field, { mine, was }] of fields) {
      const onshape = nowLoaded[field];
      if (sameValue(field, onshape, mine)) continue; // Onshape has it already
      // The engineer comes from the database, not Onshape: never an "Onshape changed it".
      if (field !== "engineer" && !sameValue(field, onshape, was)) conflicts.push({ rowId, item, field, kind: "changed", mine, onshape });
      patch[field] = mine;
      kept++;
    }
    if (fromName !== undefined && "catalogNumber" in patch && sameValue("catalogNumber", patch.catalogNumber, fromName)) {
      patch.catalogNumberFromName = fromName;
    }
    if (Object.keys(patch).length > 0) toApply.set(rowId, patch);
  }

  const rows = freshRows.map((r) => {
    const patch = toApply.get(r.id);
    // The final row (name and number after the edits) gets the load's fill too.
    return patch ? fillCatalogNumberFromName(retrackRow({ ...r, ...patch } as AssemblyBomRow)) : r;
  });
  return { rows, kept, conflicts };
}

/** Name and material, compared ignoring case and repeated spaces. */
const comparable = (value: unknown) => String(value ?? "").trim().replace(/\s+/g, " ").toLowerCase();

/**
 * Publish's question (the user's rule): for every item, its NAME and a
 * part's MATERIAL in the panel vs in Onshape now (after Publish re-read it).
 * Each difference is asked, whether or not Onshape changed since the load;
 * nothing else is. Onshape's empty material vs one set here is asked too
 * (then the model should get it). Locked items (Standard Content, vendor,
 * marked standard) are skipped; so are values Onshape didn't give.
 */
export function publishConflicts(rows: AssemblyBomRow[]): EditConflict[] {
  const conflicts: EditConflict[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (seen.has(row.id)) continue; // a shared sub-assembly's rows are one item
    seen.add(row.id);
    if (isLockedRow(row) || !row.onshape) continue;
    const values = row as unknown as Values;
    for (const field of row.isAssembly ? ["name"] : ["name", "material"]) {
      const onshape = (row.onshape as Values)[field];
      if (onshape === undefined) continue;
      if (comparable(values[field]) === comparable(onshape)) continue;
      conflicts.push({ rowId: row.id, item: String(row.name ?? ""), field, kind: "changed", mine: values[field], onshape });
    }
  }
  return conflicts;
}

/** Puts Onshape's value back for one "changed" conflict (the dialog's "Take Onshape's"). */
export function takeOnshape(rows: AssemblyBomRow[], conflict: EditConflict): AssemblyBomRow[] {
  if (conflict.kind !== "changed") return rows;
  return rows.map((r) =>
    r.id === conflict.rowId ? fillCatalogNumberAfterEdit(r, retrackRow({ ...r, [conflict.field]: conflict.onshape } as AssemblyBomRow)) : r
  );
}

/** Catalog numbers edited (or filled) in the panel, by row id: a refresh looks parts up by them. */
export function editedCatalogNumbers(rows: AssemblyBomRow[]): Map<string, string> {
  const numbers = new Map<string, string>();
  for (const row of rows) {
    if (row.isAssembly || numbers.has(row.id)) continue;
    if (changedFields(row, row.loaded).includes("catalogNumber")) numbers.set(row.id, String(row.catalogNumber ?? "").trim());
  }
  return numbers;
}
