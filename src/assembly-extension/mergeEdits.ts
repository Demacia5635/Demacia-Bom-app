/**
 * Refresh BOM keeps the user's edits: after the tree is reloaded from Onshape,
 * each edit (a cell that differs from what was loaded, changedFields vs
 * `loaded`) is put back on the fresh row with the same ID, so it stays
 * "modified" until Publish BOM. Conflicts are listed for the user:
 * - "gone": the item isn't in the assembly any more (the edit can't be kept);
 * - "changed": Onshape changed the same cell meanwhile. The user's value is
 *   kept by default; "Take Onshape's" (takeOnshape) puts Onshape's back.
 */
import type AssemblyBomRow from "./AssemblyBomRow";
import { changedFields, retrackRow, sameValue } from "./rowRules";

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
function editsOf(rows: AssemblyBomRow[]): Map<string, { item: string; fields: Map<string, { mine: unknown; was: unknown }> }> {
  const edits = new Map<string, { item: string; fields: Map<string, { mine: unknown; was: unknown }> }>();
  for (const row of rows) {
    if (edits.has(row.id)) continue; // a shared sub-assembly's rows carry the same edits
    const fields = changedFields(row, row.loaded);
    if (fields.length === 0) continue;
    const values = row as unknown as Values;
    const loaded = (row.loaded ?? {}) as Values;
    edits.set(row.id, { item: String(row.name ?? ""), fields: new Map(fields.map((f) => [f, { mine: values[f], was: loaded[f] }])) });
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
  for (const [rowId, { item, fields }] of edits) {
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
      if (!sameValue(field, onshape, was)) conflicts.push({ rowId, item, field, kind: "changed", mine, onshape });
      patch[field] = mine;
      kept++;
    }
    if (Object.keys(patch).length > 0) toApply.set(rowId, patch);
  }

  const rows = freshRows.map((r) => {
    const patch = toApply.get(r.id);
    return patch ? retrackRow({ ...r, ...patch } as AssemblyBomRow) : r;
  });
  return { rows, kept, conflicts };
}

/** Puts Onshape's value back for one "changed" conflict (the dialog's "Take Onshape's"). */
export function takeOnshape(rows: AssemblyBomRow[], conflict: EditConflict): AssemblyBomRow[] {
  if (conflict.kind !== "changed") return rows;
  return rows.map((r) =>
    r.id === conflict.rowId ? retrackRow({ ...r, [conflict.field]: conflict.onshape } as AssemblyBomRow) : r
  );
}
