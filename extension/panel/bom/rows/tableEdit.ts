/**
 * A table edit applied to the rows (moved out of BomPage.tsx unchanged): the
 * page's side effects (undo step, saving, loading insides) stay there.
 *
 * Table edits stay in this browser until Publish BOM: cells that differ from
 * the database (or, for items not saved yet, from what was loaded) are
 * marked. Standard Content / vendor parts / the insides of a bought
 * sub-assembly: nothing editable, except a vendor part's Part type (Purchased
 * on load, vendorPurchased.ts). Bought
 * (Standard or Purchased): only the Part type. A mirrored copy and its
 * original share their Part type (linkMirroredPartTypes). While `locked` (a refresh, publish or loading runs) cell
 * edits are refused (they would be lost).
 */
import type AssemblyBomRow from "../models/assemblyBomRow";
import { canPickPartType, changedFields, EDITABLE_FIELDS, fileRuleForMaterial, fillCatalogNumberAfterEdit, isExternalRow, markBoughtInsides } from "./rowRules";
import { isBoughtRow, isPartType } from "./partType";
import { linkMirroredPartTypes } from "./mirrorCopies";

interface TableEditResult {
  nextRows: AssemblyBomRow[];
  /** A cell value changed (not just a row expanded or collapsed): undoable. */
  edited: boolean;
  /** Some cell edits were refused (put back). */
  blocked: boolean;
  /** Sub-assemblies that stopped being bought: their insides need loading. */
  unmarkedNow: AssemblyBomRow[];
}

export function applyTableEdit(rows: AssemblyBomRow[], newData: AssemblyBomRow[], locked: boolean): TableEditResult {
  const previousById = new Map(rows.map((r) => [r.id, r]));
  // Items used only inside bought sub-assemblies: locked (whichever way the edit came).
  const onlyInsideBought = new Set(markBoughtInsides(rows).filter((r) => r.insideBought).map((r) => r.id));
  let blocked = false;
  /** A cell value changed (not just a row expanded or collapsed): undoable. */
  let edited = false;

  // Sub-assemblies that stopped being bought (Part type back to Regular) in
  // this edit. A bought one keeps its insides: shown under it, locked, left
  // out of checks and publishing (withoutBoughtInsides).
  const unmarkedNow: AssemblyBomRow[] = [];

  const editedRows = newData.map((shown) => {
    // insideBought is the table's (markBoughtInsides), never kept in the rows.
    const { insideBought: _shown, ...rest } = shown;
    let row = rest as AssemblyBomRow;
    const insideBought = onlyInsideBought.has(row.id);
    const prev = previousById.get(row.id);
    if (!prev) return row;
    const editedKeys = EDITABLE_FIELDS.filter(
      (k) => (row as unknown as Record<string, unknown>)[k] !== (prev as unknown as Record<string, unknown>)[k]
    );
    if (editedKeys.length === 0) return row; // e.g. expanding/collapsing a row
    // Standard Content / vendor parts: nothing editable but a vendor part's
    // Part type. Bought: only the Part type (to change it back). A value that
    // isn't a Part type (pasted text) is refused. Mid-refresh or mid-publish edits would be lost.
    const refused = editedKeys.filter((k) =>
      k === "partType"
        ? locked || insideBought || !canPickPartType(prev) || !isPartType(row.partType)
        : locked || insideBought || isExternalRow(prev) || isBoughtRow(prev)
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
    // A Part type picked now is the user's, not the load's vendor mark.
    if (editedKeys.includes("partType") && !refused.includes("partType") && row.partTypeFromVendor) row = { ...row, partTypeFromVendor: undefined };
    // (Table writes an edit to every row with this id, i.e. every use of the
    // item; each sub-assembly is listed once here.)
    // A name that starts with a catalog number fills an empty one (same undo step).
    if (editedKeys.some((k) => (k === "name" || k === "catalogNumber") && !refused.includes(k))) row = fillCatalogNumberAfterEdit(prev, row);
    if (row.isAssembly && !isBoughtRow(row) && isBoughtRow(prev) && !unmarkedNow.some((r) => r.id === row.id)) {
      unmarkedNow.push(row);
    }
    // Marked only while it differs from the saved (or loaded) value: typing
    // something and then removing it leaves the cell unmarked.
    return { ...row, modified: changedFields(row, row.baseline ?? row.loaded) };
  });

  // A mirrored copy and its original: one Part type (the user's rule, 2026-12-22).
  const linked = linkMirroredPartTypes(rows, editedRows, (r) => canPickPartType(r) && !onlyInsideBought.has(r.id));
  for (const r of linked.unmarkedNow) if (!unmarkedNow.some((u) => u.id === r.id)) unmarkedNow.push(r);
  return { nextRows: linked.rows, edited, blocked, unmarkedNow };
}
