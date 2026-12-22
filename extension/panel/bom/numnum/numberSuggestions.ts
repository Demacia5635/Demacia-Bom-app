/**
 * AutoCATNUM (DEMO)'s suggestion for an item whose catalog number has a
 * problem (missing, not a catalog number, used twice, not under its
 * assembly): shown in the problem box with a one-click "Use it" (the user's
 * request, 2026-12-22). Using it is a normal edit (Undo, Revert), saved on
 * Publish. Nothing is sent anywhere to work it out.
 *
 * How: the problem items' numbers are taken off, and numNum numbers them as
 * it numbers empty items (the lowest free number in their assembly's own
 * range). Never a number already used in the tree or the Part Studio, a
 * problem item's current number (a twin's), or another suggestion shown at
 * the same time: two cards both on 2603-1102 get 2603-1103 and 2603-1104.
 * Items AutoCATNUM can't number (locked, bought) get none.
 */
import type AssemblyBomRow from "../models/assemblyBomRow";
import type { CatalogNode } from "../../../../shared/util/parts/catalogNumbers";
import { parseCatalogNumber } from "../../../../shared/util/parts/catalogNumbers";
import { catalogTreeOf, TOP_ASSEMBLY_ID } from "../problems/workOrderProblems";
import { isLockedRow } from "../rows/rowRules";
import { numNum, partsAssemblyNumber } from "./numNum";

/** Row IDs whose catalog number has a problem (from a problems map: by row ID, then field). */
export function catalogProblemIds(problems: ReadonlyMap<string, ReadonlyMap<string, string>>): Set<string> {
  return new Set([...problems].filter(([id, byField]) => id !== TOP_ASSEMBLY_ID && byField.has("catalogNumber")).map(([id]) => id));
}

/** numNum on `root` with the problem items' numbers taken off; their new numbers (only ones that differ). */
function renumber(root: CatalogNode, rows: AssemblyBomRow[], ids: ReadonlySet<string>, extraTaken: Iterable<string>): Map<string, string> {
  const taken = new Set([...extraTaken].map((n) => n.trim()).filter(Boolean));
  const blank = (n: CatalogNode): CatalogNode => {
    const off = ids.has(n.id) && !n.exempt;
    if (off && n.number.trim()) taken.add(n.number.trim());
    return { ...n, number: off ? "" : n.number, children: n.children.map(blank) };
  };
  const result = numNum(blank(root), { taken });
  const byId = new Map(rows.map((r) => [r.id, r]));
  const out = new Map<string, string>();
  for (const id of ids) {
    const number = result.assignments.get(id);
    const row = byId.get(id);
    if (!number || !row || isLockedRow(row) || number === String(row.catalogNumber ?? "").trim()) continue;
    out.set(id, number);
  }
  return out;
}

/** Suggestions in an assembly's tree (the BOM table), by row ID. */
export function suggestTreeNumbers(rows: AssemblyBomRow[], top: { name: string; number: string }, problemIds: ReadonlySet<string>): Map<string, string> {
  if (problemIds.size === 0) return new Map();
  return renumber(catalogTreeOf(rows, top, isLockedRow), rows, problemIds, []);
}

/** The assemblies a part is used in (UsedInBom: their catalog numbers). */
export interface StudioUse {
  catalogNumber: string;
}

/**
 * Suggestions for a Part Studio's cards, by row ID. A Part Studio has no
 * assembly around it, so:
 * a) its parts' own numbers say which assembly they belong to (the first one
 *    in Onshape's order that is a catalog number: 2603-1102 → 2603-1100),
 *    problem cards' numbers included; the problem cards get the lowest free
 *    numbers there;
 * b) else a card used in exactly one assembly with a number gets the lowest
 *    free number in that assembly (only the numbers of this Part Studio are
 *    known here: Publish's check still warns when the database has it);
 * c) else (in no assembly, nothing numbered) none: AutoCATNUM's dialog asks
 *    for a start.
 */
export function suggestStudioNumbers(
  rows: AssemblyBomRow[],
  problemIds: ReadonlySet<string>,
  /** Where each card's part is used, by row ID (null while it's read). */
  usedIn: ((row: AssemblyBomRow) => readonly StudioUse[] | undefined) | null
): Map<string, string> {
  if (problemIds.size === 0) return new Map();
  const made = rows.filter((r) => !isLockedRow(r));
  const node = (r: AssemblyBomRow): CatalogNode => ({ id: r.id, name: r.name, number: String(r.catalogNumber ?? ""), isAssembly: false, exempt: false, children: [] });
  const studio = studioAssemblyNumber(made);
  if (studio) {
    return renumber({ id: TOP_ASSEMBLY_ID, name: "", number: studio, isAssembly: true, exempt: false, children: made.map(node) }, rows, problemIds, []);
  }
  if (!usedIn) return new Map();
  const out = new Map<string, string>();
  // Every number on the page is taken, and each suggestion once given.
  const taken = new Set(made.map((r) => String(r.catalogNumber ?? "").trim()).filter(Boolean));
  for (const row of made) {
    if (!problemIds.has(row.id)) continue;
    const homes = [...new Set((usedIn(row) ?? []).map((b) => String(b.catalogNumber ?? "").trim()).filter((n) => isAssemblyNumber(n)))];
    if (homes.length !== 1) continue;
    const one = renumber({ id: TOP_ASSEMBLY_ID, name: "", number: homes[0], isAssembly: true, exempt: false, children: [node(row)] }, rows, new Set([row.id]), taken);
    const number = one.get(row.id);
    if (number) {
      out.set(row.id, number);
      taken.add(number);
    }
  }
  return out;
}

/** The assembly a Part Studio's numbered parts belong to: the first part's (Onshape's order) that is a catalog number. */
export function studioAssemblyNumber(made: AssemblyBomRow[]): string | null {
  for (const r of made) {
    const up = partsAssemblyNumber(String(r.catalogNumber ?? ""));
    if (up) return up;
  }
  return null;
}

/** A catalog number that can be an assembly's (ends in 0). */
const isAssemblyNumber = (text: string): boolean => {
  const n = parseCatalogNumber(text);
  return !!n && n.digits[3] === 0;
};
