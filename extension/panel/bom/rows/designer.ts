/**
 * The Designer a row shows (the user, 2026-12-24; Web's shared rule): a
 * purchased item's producer (its vendor, else its catalog number's maker,
 * else "Generic Purchased Item"), "Standard Item" for a standard one, else
 * the designer saved or typed. Display only: Publish still saves "Standard
 * Part" as a bought item's engineer, so nothing changes in the database.
 */
import { designerText } from "../../../../shared/util/parts/designer.strings";
import type AssemblyBomRow from "../models/assemblyBomRow";
import { partTypeOf } from "./partType";

/** The row's Designer text, by its current Part type (Standard Content is always Standard). */
export function rowDesignerText(row: Pick<AssemblyBomRow, "partType" | "isStandardContent" | "engineer" | "vendor" | "catalogNumber">): string {
  return designerText({ engineer: row.engineer, vendor: row.vendor, catalogNumber: row.catalogNumber, partType: partTypeOf(row) });
}
