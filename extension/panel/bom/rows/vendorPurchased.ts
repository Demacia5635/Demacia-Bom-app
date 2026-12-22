/**
 * A part or sub-assembly with a vendor is Purchased (the user's rule,
 * 2026-12-22: "if a part has a vendor, it should automatically be marked as
 * Purchased"). It replaces the #44 rule of 2026-12-21 that a vendor alone
 * makes nothing bought.
 *
 * On every load, a Regular item with a vendor (from Onshape: the panel never
 * edits a vendor) becomes Purchased: an unpublished change, said on hover
 * (partTypeFromVendor), saved on Publish. Saved Regular ones too: a Regular
 * picked by hand can't be told from the old default, so "Regular with a
 * vendor" lasts only until the next load (the user chose this, 2026-12-22).
 * It can still be changed in the list. Standard Content stays Standard; a
 * Standard pick stays Standard. Not the insides of a bought sub-assembly
 * (they aren't published), and not a row whose Part type is already an
 * unpublished change (a saved copy of the tree keeps the user's pick).
 * Sub-assemblies first, so a vendor kit's insides are left as its insides.
 * The same array when there's nothing to mark.
 */
import type AssemblyBomRow from "../models/assemblyBomRow";
import { partTypeOf } from "./partType";
import { changedFields, rowsInsideBought } from "./rowRules";

/** Whether the item has a vendor (Onshape's Vendor field, not blank). */
export const hasVendor = (row: Pick<AssemblyBomRow, "vendor">): boolean => String(row.vendor ?? "").trim() !== "";

export function markVendorPurchased(rows: AssemblyBomRow[]): AssemblyBomRow[] {
  const mark = (list: AssemblyBomRow[], assemblies: boolean): AssemblyBomRow[] => {
    const inside = rowsInsideBought(list);
    const ids = new Set(
      list
        .filter(
          (r) =>
            !!r.isAssembly === assemblies &&
            hasVendor(r) &&
            !r.isStandardContent &&
            partTypeOf(r) === "regular" &&
            !r.modified?.includes("partType") &&
            !inside.has(r)
        )
        .map((r) => r.id)
    );
    if (ids.size === 0) return list;
    return list.map((r) => {
      if (!ids.has(r.id)) return r;
      const marked: AssemblyBomRow = { ...r, partType: "purchased", partTypeFromVendor: true };
      return { ...marked, modified: changedFields(marked, marked.baseline ?? marked.loaded) };
    });
  };
  return mark(mark(rows, true), false);
}
