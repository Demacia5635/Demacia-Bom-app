/**
 * A part's (or sub-assembly's) type, issue #44: a picklist that replaced the
 * "Standard" tick (the user, 2026-12-21).
 * - "regular": made by the team (the default);
 * - "standard": Onshape Standard Content and the "-Mirrored" copies of bought
 *   items, set automatically by the extension;
 * - "purchased": picked by hand in the extension (a motor, a bearing, a kit).
 *
 * Standard and Purchased are both bought: exempt from the catalog-number
 * rules, no revision, listed in work orders as bought items, and a bought
 * sub-assembly's contents aren't looked into.
 *
 * Records saved before the field existed have none; partTypeOf derives it
 * (the user, 2026-12-21): Onshape Standard Content (isStandardContent without
 * markedStandard) is Standard; the old hand tick (markedStandard, saved with
 * isStandardContent too) is Purchased; everything else Regular. A vendor
 * alone doesn't count. A mirror auto-tick is stored like a hand tick, so it
 * reads as Purchased until the extension saves its type (Standard).
 *
 * Shared with the server (bundled by build:server): no i18n or React here.
 */

export const PART_TYPES = ["regular", "standard", "purchased"] as const;

export type PartType = (typeof PART_TYPES)[number];

/** The fields partTypeOf reads (a part record, a BOM record or a table row). */
export interface PartTypeFields {
  partType?: unknown;
  isStandardContent?: unknown;
  markedStandard?: unknown;
}

export function isPartType(value: unknown): value is PartType {
  return typeof value === "string" && (PART_TYPES as readonly string[]).includes(value);
}

/** The record's type: its stored partType, or (none stored) the one derived from the older fields. */
export function partTypeOf(record: PartTypeFields | null | undefined): PartType {
  if (!record) return "regular";
  if (isPartType(record.partType)) return record.partType;
  if (record.markedStandard) return "purchased";
  return record.isStandardContent ? "standard" : "regular";
}

/** Bought rather than made: Standard or Purchased. */
export function isBoughtType(record: PartTypeFields | null | undefined): boolean {
  return partTypeOf(record) !== "regular";
}
