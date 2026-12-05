import type WorkOrderTableRow from "../table/WorkOrderTableRow";

/**
 * CNC groups: parts of a work order cut together in one CNC run (one G-code),
 * because they have the same thickness and material. In the table they sit
 * next to each other and share one Links cell. Stored in the work order's
 * cncGroups (server: POST /db/workOrder/id/:id/cncGroup), apart from its
 * parts, so a part's own links come back when it leaves a group.
 */
export interface CncGroup {
  id: string;
  partIDs: string[];
  links: string;
}

/** Groups as stored or sent by the server (fields may be missing), with the defaults filled in. */
export function toCncGroups(groups: { id: string; partIDs?: string[]; links?: string }[] | undefined): CncGroup[] {
  return (groups ?? []).map((g) => ({ id: g.id, partIDs: g.partIDs ?? [], links: g.links ?? "" }));
}

/** Methods whose parts are never cut on the CNC, so they aren't suggested. */
const NOT_CNC = new Set(["Lathed", "Printed", "Externally produced", "Purchased"]);

/** A part's thickness in mm: the smallest side of its size ("25 × 8 × 6 mm" -> 6), or null. */
export function partThickness(size: string | undefined): number | null {
  const sides = (size ?? "").match(/\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  return sides.length === 3 ? Math.min(...sides) : null;
}

/** A part's three sides in mm ("25 × 8 × 6 mm" -> [25, 8, 6]), or null when its size isn't known. */
export function partSides(size: string | undefined): number[] | null {
  const text = (size ?? "").trim();
  if (text && !/mm$/i.test(text)) return null; // only millimetres are compared
  const sides = text.match(/\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  return sides.length === 3 ? sides : null;
}

/** Two sides count as the same within this (3 and 3.0001 match; 3 and 3.1 don't). */
export const SIDE_TOLERANCE_MM = 0.05;

const hasSide = (sides: number[], mm: number) => sides.some((s) => Math.abs(s - mm) <= SIDE_TOLERANCE_MM);

/** Shown on a part that can't be checked for a CNC merge. */
export const SIZE_UNKNOWN_HINT = "Size unknown: publish the BOM again from the extension to save it";

/**
 * The CNC merge rule: parts can be cut in one run only when they all share
 * at least one dimension, on any axis (3 × 50 × 150, 50 × 3 × 200 and
 * 500 × 200 × 3 all have a 3). Returns the shared side in mm (the largest
 * when several are shared), or null: none in common, or a size unknown.
 */
export function sharedSide(rows: Pick<WorkOrderTableRow, "size">[]): number | null {
  const all = rows.map((r) => partSides(r.size));
  if (all.length === 0 || all.some((s) => s === null)) return null;
  const [first, ...rest] = all as number[][];
  const common = first.filter((mm) => rest.every((sides) => hasSide(sides, mm)));
  return common.length ? Math.max(...common) : null;
}

/**
 * The biggest set of these rows that share a dimension (with that side), for
 * a selected range that mixes sizes: the others are left out. Rows without a
 * known size are never in it. Ties go to the larger side.
 */
export function largestSharingGroup<R extends Pick<WorkOrderTableRow, "size">>(rows: R[]): { side: number; rows: R[] } | null {
  const sized = rows.map((r) => ({ r, sides: partSides(r.size) })).filter((x): x is { r: R; sides: number[] } => x.sides !== null);
  let best: { side: number; rows: R[] } | null = null;
  for (const { sides } of sized) {
    for (const mm of sides) {
      const members = sized.filter((x) => hasSide(x.sides, mm)).map((x) => x.r);
      if (!best || members.length > best.rows.length || (members.length === best.rows.length && mm > best.side)) best = { side: mm, rows: members };
    }
  }
  return best && best.rows.length >= 2 ? best : null;
}

/** "6 mm", "6.4 mm" */
export function mmText(mm: number): string {
  return `${Math.round(mm * 10) / 10} mm`;
}

export interface CncSuggestion {
  /** e.g. "6 mm · Aluminum 6061" */
  label: string;
  partIDs: string[];
  names: string[];
}

/** Whether a row could be cut on the CNC (made here, not lathed / printed / bought). */
export function isCncCandidate(row: WorkOrderTableRow): boolean {
  return !row.isStandardContent && !row.markedStandard && (row.vendor ?? "").trim() === "" && !NOT_CNC.has(row.manufacturingMethod);
}

/**
 * Parts that could share a CNC run: same thickness and material, not in a
 * group yet. Thicknesses are rounded to 0.1 mm and grouped by that value
 * (not "within 0.1 mm of each other", which would chain 6.0, 6.1 and 6.2
 * into one group). Parts without a size or material aren't suggested.
 */
export function suggestCncGroups(rows: WorkOrderTableRow[], grouped: ReadonlySet<string>): CncSuggestion[] {
  const byKey = new Map<string, { label: string; rows: WorkOrderTableRow[] }>();
  for (const row of rows) {
    if (!row.partID || grouped.has(row.partID) || !isCncCandidate(row)) continue;
    const thickness = partThickness(row.size);
    const material = row.material.trim();
    if (thickness === null || !material) continue;
    const rounded = Math.round(thickness * 10) / 10;
    const key = `${rounded}|${material.toLowerCase()}`;
    const entry = byKey.get(key) ?? { label: `${mmText(rounded)} · ${material}`, rows: [] };
    entry.rows.push(row);
    byKey.set(key, entry);
  }
  return [...byKey.values()]
    .filter((e) => e.rows.length >= 2)
    .map((e) => ({ label: e.label, partIDs: e.rows.map((r) => r.partID!), names: e.rows.map((r) => r.name) }));
}

/**
 * The rows as the table shows them: each group's parts placed together (where
 * its first part is), and their Links replaced by the group's. `rows` keep
 * each part's own links.
 */
export function applyCncGroups(rows: WorkOrderTableRow[], groups: CncGroup[]): WorkOrderTableRow[] {
  const groupOf = new Map<string, CncGroup>();
  for (const g of groups) for (const p of g.partIDs) groupOf.set(p, g);
  if (groupOf.size === 0) return rows;

  const membersOf = new Map<string, WorkOrderTableRow[]>();
  for (const row of rows) {
    const g = row.partID ? groupOf.get(row.partID) : undefined;
    if (g) membersOf.set(g.id, [...(membersOf.get(g.id) ?? []), row]);
  }
  const out: WorkOrderTableRow[] = [];
  const placed = new Set<string>();
  for (const row of rows) {
    const g = row.partID ? groupOf.get(row.partID) : undefined;
    if (!g) {
      out.push(row);
      continue;
    }
    if (placed.has(g.id)) continue;
    placed.add(g.id);
    for (const member of membersOf.get(g.id) ?? []) out.push({ ...member, cncGroupID: g.id, links: g.links });
  }
  return out;
}

/** Links for a new group: each member's own links, without repeats. */
export function combinedLinks(rows: WorkOrderTableRow[]): string {
  return [...new Set(rows.map((r) => (r.links ?? "").trim()).filter(Boolean))].join(" ");
}
