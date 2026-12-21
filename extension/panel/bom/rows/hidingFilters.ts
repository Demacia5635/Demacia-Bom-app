/**
 * What hides a row in the panel's table, so a click that should show it (a
 * side of the mirrored-copy question) turns exactly that off (the user's
 * choice, 2026-12-13): the search, "problems only", Publish's "Show them"
 * (items without a catalog number), and "Hide standard items" /
 * "assemblies", for the row or an assembly above it. Nothing else.
 */
import type AssemblyBomRow from "../models/assemblyBomRow";
import { isHiddenByStandardToggle, needsCatalogNumber } from "./rowRules";
import { isBoughtRow } from "./partType";

export interface TableFilters {
  search: string;
  /** "Problems only" is on (and there are problems). */
  problemsOnly: boolean;
  /** The row has a problem. */
  hasProblem: boolean;
  missingNumbersOnly: boolean;
  hideStandardParts: boolean;
  hideStandardAssemblies: boolean;
}

export type HidingFilter = "search" | "problemsOnly" | "missingNumbersOnly" | "hideStandardParts" | "hideStandardAssemblies";

/** Whether the search box's text is in the row's name or catalog number (BomPage's search). */
export const matchesSearch = (row: AssemblyBomRow, search: string): boolean => {
  const q = search.trim().toLowerCase();
  return !q || [row.name, row.catalogNumber].some((v) => String(v ?? "").toLowerCase().includes(q));
};

/** The filters that hide `row`; `above`: the assemblies above it, nearest first. */
export function filtersHiding(row: AssemblyBomRow, above: readonly AssemblyBomRow[], f: TableFilters): Set<HidingFilter> {
  const out = new Set<HidingFilter>();
  if (!matchesSearch(row, f.search)) out.add("search");
  if (f.problemsOnly && !f.hasProblem) out.add("problemsOnly");
  if (f.missingNumbersOnly && !needsCatalogNumber(row)) out.add("missingNumbersOnly");
  for (const r of [row, ...above]) {
    if (f.hideStandardAssemblies && (!!r.insideBought || (r.isAssembly && isBoughtRow(r)))) out.add("hideStandardAssemblies");
    if (f.hideStandardParts && !r.isAssembly && isHiddenByStandardToggle(r)) out.add("hideStandardParts");
  }
  return out;
}
