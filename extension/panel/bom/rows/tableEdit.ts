/**
 * A table edit applied to the rows (moved out of BomPage.tsx unchanged): the
 * page's side effects (undo step, saving, loading insides) stay there.
 *
 * Table edits stay in this browser until Publish BOM: cells that differ from
 * the database (or, for items not saved yet, from what was loaded) are
 * marked. Standard Content / vendor parts: nothing editable. Marked standard:
 * only the mark. While `locked` (a refresh, publish or loading runs) cell
 * edits are refused (they would be lost).
 */
import type AssemblyBomRow from "../models/assemblyBomRow";
import { changedFields, EDITABLE_FIELDS, fileRuleForMaterial, fillCatalogNumberAfterEdit, isExternalRow } from "./rowRules";

export interface TableEditResult {
  nextRows: AssemblyBomRow[];
  /** A cell value changed (not just a row expanded or collapsed): undoable. */
  edited: boolean;
  /** Some cell edits were refused (put back). */
  blocked: boolean;
  /** Sub-assemblies whose standard mark was removed: their insides need loading. */
  unmarkedNow: AssemblyBomRow[];
}

export function applyTableEdit(rows: AssemblyBomRow[], newData: AssemblyBomRow[], locked: boolean): TableEditResult {
  const previousById = new Map(rows.map((r) => [r.id, r]));
  let blocked = false;
  /** A cell value changed (not just a row expanded or collapsed): undoable. */
  let edited = false;

  // Sub-assemblies whose standard-part mark changed in this edit.
  const markedNow: AssemblyBomRow[] = [];
  const unmarkedNow: AssemblyBomRow[] = [];

  let nextRows = newData.map((row) => {
    const prev = previousById.get(row.id);
    if (!prev) return row;
    const editedKeys = EDITABLE_FIELDS.filter(
      (k) => (row as unknown as Record<string, unknown>)[k] !== (prev as unknown as Record<string, unknown>)[k]
    );
    if (editedKeys.length === 0) return row; // e.g. expanding/collapsing a row
    // Standard Content / vendor parts: nothing editable. Marked standard: only
    // the mark (to undo it). Mid-refresh or mid-publish edits would be lost.
    const refused = editedKeys.filter(
      (k) =>
        locked || isExternalRow(prev) || (prev.markedStandard && k !== "markedStandard")
    );
    if (refused.length < editedKeys.length) edited = true;
    if (refused.length > 0) {
      blocked = true;
      row = { ...row, ...Object.fromEntries(refused.map((k) => [k, (prev as unknown as Record<string, unknown>)[k]])) } as AssemblyBomRow;
    }
    // A part's new material re-ticks its files (polycarbonate -> Parasolid...);
    // a material with no rule leaves the ticks. They can still be changed after.
    if (!row.isAssembly && editedKeys.includes("material") && !refused.includes("material")
      && !editedKeys.includes("wantStl") && !editedKeys.includes("wantParasolid")) {
      const rule = fileRuleForMaterial(String(row.material ?? ""));
      if (rule) row = { ...row, ...rule };
    }
    // (Table writes an edit to every row with this id, i.e. every use of the
    // item; each sub-assembly is listed once here.)
    // A name that starts with a catalog number fills an empty one (same undo step).
    if (editedKeys.some((k) => (k === "name" || k === "catalogNumber") && !refused.includes(k))) row = fillCatalogNumberAfterEdit(prev, row);
    if (row.isAssembly && !!row.markedStandard !== !!prev.markedStandard) {
      const list = row.markedStandard ? markedNow : unmarkedNow;
      if (!list.some((r) => r.id === row.id)) list.push(row);
    }
    // Marked only while it differs from the saved (or loaded) value: typing
    // something and then removing it leaves the cell unmarked.
    return { ...row, modified: changedFields(row, row.baseline ?? row.loaded) };
  });

  // A sub-assembly marked standard is one bought item: its insides go.
  if (markedNow.length > 0) {
    const childrenOf = new Map<string, string[]>();
    for (const r of nextRows) if (r.parentId) childrenOf.set(r.parentId, [...(childrenOf.get(r.parentId) ?? []), r.id]);
    const drop = new Set<string>();
    const collect = (id: string) => {
      for (const child of childrenOf.get(id) ?? []) {
        if (!drop.has(child)) {
          drop.add(child);
          collect(child);
        }
      }
    };
    markedNow.forEach((r) => collect(r.id));
    nextRows = nextRows.filter((r) => !drop.has(r.id));
  }

  return { nextRows, edited, blocked, unmarkedNow };
}
