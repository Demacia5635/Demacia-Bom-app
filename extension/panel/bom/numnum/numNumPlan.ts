/**
 * NumNum in the panel (shown as "AutoCATNUM (DEMO)", for every signed-in team member: canUseNumNum): from the panel's rows to numNum's tree,
 * the proposals in Onshape's order, and the rows with the chosen numbers.
 * Defaults (local/NUMNUM.md, 2026-12-14): only empty numbers are filled;
 * Onshape's order, assemblies first; a part used in several places gets one
 * number; Apply makes normal unsaved edits (saved on Publish BOM).
 */
import type AssemblyBomRow from "../models/assemblyBomRow";
import type { CatalogNode } from "../../../../shared/util/parts/catalogNumbers";
import { catalogTreeOf, TOP_ASSEMBLY_ID } from "../problems/workOrderProblems";
import { numNum, type NumNumResult } from "./numNum";
import { isLockedRow } from "../rows/rowRules";

/**
 * Who sees AutoCATNUM (DEMO): every signed-in team member, not just the admin
 * (the user's rule, 2026-12-22). It only suggests numbers: nothing changes
 * until Apply, the numbers are then normal edits (Undo, Revert), and only
 * Publish BOM saves them, with the same checks as typed numbers.
 */
export const canUseNumNum = (session: { user: unknown } | null | undefined): boolean => !!session?.user;

/** One new number, as the dialog lists it. */
export interface NumNumProposal {
  id: string;
  name: string;
  isAssembly: boolean;
  number: string;
}

export interface NumNumPlan {
  /** numNum's tree (the panel's made rows, the top as TOP_ASSEMBLY_ID). */
  root: CatalogNode;
  result: NumNumResult;
  /** The new numbers in Onshape's order (the top's, which has no row, left out: `topNumber`). */
  proposals: NumNumProposal[];
  /** A number for the top assembly, which only Onshape can change (the dialog says so). */
  topNumber?: string;
}

/** The plan for the made rows (withoutBoughtInsides) under the opened top. */
export function planNumNum(rows: AssemblyBomRow[], top: { name: string; number: string }, start?: string): NumNumPlan {
  const root = catalogTreeOf(rows, top, isLockedRow);
  const result = numNum(root, start ? { start } : {});
  const proposals: NumNumProposal[] = [];
  const seen = new Set<string>();
  const walk = (node: CatalogNode) => {
    for (const child of node.children) {
      const number = result.assignments.get(child.id);
      if (number && !seen.has(child.id)) {
        seen.add(child.id);
        proposals.push({ id: child.id, name: child.name, isAssembly: child.isAssembly, number });
      }
      walk(child);
    }
  };
  walk(root);
  const topNumber = result.assignments.get(TOP_ASSEMBLY_ID);
  return { root, result, proposals, ...(topNumber ? { topNumber } : {}) };
}

/** The rows with these catalog numbers (every use of an item). The same array when nothing changes. */
export function withCatalogNumbers(rows: AssemblyBomRow[], numbers: ReadonlyMap<string, string>): AssemblyBomRow[] {
  if (![...numbers.keys()].some((id) => id !== TOP_ASSEMBLY_ID)) return rows;
  return rows.map((r) => {
    const number = numbers.get(r.id);
    return number !== undefined && number !== r.catalogNumber ? { ...r, catalogNumber: number } : r;
  });
}

/** The example for the start of the numbers (the dialog's hint): the season's year, then "14-3" (e.g. 2714-3). */
export const startExample = (now: Date = new Date()) => `${seasonYear(now)}14-3`;

/**
 * The season's year (AA) for the start's example: a season is named
 * after the year it competes in, and its work starts in September (Sep–Dec
 * count as the next year). TODO: confirm with the user (sent to Monitor 2026-12-14).
 */
export function seasonYear(now: Date = new Date()): string {
  const year = now.getMonth() >= 8 ? now.getFullYear() + 1 : now.getFullYear();
  return String(year % 100).padStart(2, "0");
}
