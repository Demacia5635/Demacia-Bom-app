/**
 * A part's or sub-assembly's type (#44, the user's rules, 2026-12-21):
 * "regular" (made here, the default), "standard" or "purchased". Standard and
 * Purchased are both bought: locked, no files or revision, exempt from the
 * catalog-number rules, and a bought sub-assembly's contents aren't checked or
 * published. It replaces the old Standard tick (markedStandard).
 *
 * Automatic Standard: Onshape Standard Content, and a "-Mirrored" copy of a
 * bought item (mirrorCopies.ts). Automatic Purchased: a Regular item with a
 * vendor, on every load (vendorPurchased.ts; the user's rule of 2026-12-22,
 * replacing "a vendor alone makes nothing bought"). Everything else is Regular
 * until someone picks from the list. Saved on Publish BOM (the server stores
 * and checks it).
 */
import type AssemblyBomRow from "../models/assemblyBomRow";
import { tRows } from "../../i18n/texts/rows";
import { isPartType, PART_TYPES, partTypeOf as partTypeOfRecord, type PartType } from "../../../../shared/util/parts/partType";

/**
 * The shared rule (the server's): PART_TYPES, isPartType, and a saved
 * record's type (partTypeOfRecord: its stored value; else Standard for a part
 * saved as Standard Content without the old hand mark; else Regular).
 */
export { isPartType, PART_TYPES, partTypeOfRecord, type PartType };

/** A row's type: Onshape Standard Content is always Standard. */
export function partTypeOf(row: Pick<AssemblyBomRow, "partType" | "isStandardContent">): PartType {
  if (row.isStandardContent) return "standard";
  return isPartType(row.partType) ? row.partType : "regular";
}

/** Standard or Purchased: bought, not made. */
export const isBoughtPick = (type: PartType): boolean => type !== "regular";

/** Whether a row is bought (Standard or Purchased), by its current pick. */
export function isBoughtRow(row: Pick<AssemblyBomRow, "partType" | "isStandardContent">): boolean {
  return isBoughtPick(partTypeOf(row));
}

/** A type as shown in the list (the stored value stays the key). */
export function partTypeLabel(type: string): string {
  switch (type) {
    case "standard":
      return tRows("partTypeStandard");
    case "purchased":
      return tRows("partTypePurchased");
    default:
      return tRows("partTypeRegular");
  }
}
