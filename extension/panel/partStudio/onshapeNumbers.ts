/**
 * On the Part Studio page, a catalog number set on a card (typed, AutoCATNUM's
 * Apply, its suggestion's "Use it", or Undo edits) is written to the part's
 * Part number in Onshape right away (the user's rule, 2026-12-22; assemblies
 * still write on Publish BOM). The database still saves it on Publish.
 *
 * - Only in a workspace: a version or microversion can't be changed, so the
 *   number can't be edited there (the card says to open the workspace).
 * - Only the Part number property, by the part's own metadata route, only
 *   for a part of the Part Studio that is loaded now: nothing is sent once the
 *   tab shows another document or element.
 * - Once, when the edit is committed (Enter or leaving the field), and only
 *   when the number changed. Writes go one at a time, in order.
 * - Undo edits writes back only the number Onshape had when the page loaded.
 * - A failed write keeps the number on the card as an edit, says why there,
 *   and Publish tries the write again (publishPart's writeEditsToOnshape).
 */
import type { OnshapeKey } from "../bom/api/bomApi";
import type AssemblyBomRow from "../bom/models/assemblyBomRow";
import { changedFields, isLockedRow } from "../bom/rows/rowRules";

/** Whether numbers on this page can be written: a workspace tab. */
export const canWriteNumbers = (key: OnshapeKey | null | undefined): boolean => key?.wvmType === "w";

/** Whether `row` is a part of the Part Studio `key` names (a workspace). */
export function isPartOf(row: Pick<AssemblyBomRow, "documentID" | "wvmType" | "wvmID" | "elementID">, key: OnshapeKey | null | undefined): boolean {
  return !!key && canWriteNumbers(key) && row.wvmType === "w" && row.documentID === key.documentID && row.wvmID === key.wvmID && row.elementID === key.elementID;
}

/** The number to write per row: the editable rows whose catalog number changed between `before` and `after`. */
export function numberChanges(before: AssemblyBomRow[], after: AssemblyBomRow[]): Map<string, string> {
  const was = new Map(before.map((r) => [r.id, String(r.catalogNumber ?? "")]));
  const out = new Map<string, string>();
  for (const r of after) {
    const old = was.get(r.id);
    const now = String(r.catalogNumber ?? "");
    if (old !== undefined && old !== now && !isLockedRow(r)) out.set(r.id, now);
  }
  return out;
}

/** The number Onshape has now for this row (what was loaded, or last written). */
export const onshapeNumberOf = (row: AssemblyBomRow): string => String((row.loaded as Record<string, unknown> | undefined)?.catalogNumber ?? "");

/** `row` once Onshape has `number`: no longer an Onshape change (Publish won't write it again); still an edit for the database. */
export function withOnshapeNumber(row: AssemblyBomRow, number: string): AssemblyBomRow {
  const loaded = { ...(row.loaded ?? {}), catalogNumber: number };
  const next = { ...row, loaded };
  return { ...next, modified: changedFields(next, next.baseline ?? next.loaded) };
}

/**
 * Writes one number, unless the page no longer shows this part's Part
 * Studio (`stillLoaded`) or Onshape already has it. "skipped" then.
 */
export async function writeNumber(
  row: AssemblyBomRow,
  number: string,
  stillLoaded: (row: AssemblyBomRow) => boolean,
  write: (key: OnshapeKey, partID: string, data: Record<string, unknown>) => Promise<unknown>
): Promise<"written" | "skipped"> {
  if (!stillLoaded(row) || number === onshapeNumberOf(row)) return "skipped";
  const key: OnshapeKey = { documentID: row.documentID, wvmType: "w", wvmID: row.wvmID, elementID: row.elementID };
  await write(key, row.entityID, { catalogNumber: number });
  return "written";
}
