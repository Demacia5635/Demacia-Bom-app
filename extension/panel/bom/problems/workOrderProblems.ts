/**
 * What would stop a work order for the panel's tree: the website's
 * CreatingWO checks, shown on the cells before publishing.
 */
import type AssemblyBomRow from "../models/assemblyBomRow";
import type { CatalogNode } from "../../../../shared/util/parts/catalogNumbers";
import { workOrderCatalogProblems } from "../../../../shared/util/parts/workOrderCatalog";
import { catalogProblemText } from "../../../../shared/util/parts/parts.strings";
import { isExemptRow, isExternalRow, STANDARD_PART_ENGINEER } from "../rows/rowRules";
import { findSameNumberGroups, itemsText } from "../rows/sameParts";
import { tProblems } from "../../i18n/texts/problems";

/** Row ID used for the top assembly (which has no row) in the problem list. */
export const TOP_ASSEMBLY_ID = "__top__";

/**
 * The tree as the catalog-number rules see it (a part used in several places
 * is in each); the top assembly is TOP_ASSEMBLY_ID. Bought and locked items
 * are exempt. Also NumNum's input (numnum/numNum.ts).
 */
export function catalogTreeOf(
  rows: AssemblyBomRow[],
  top: { name: string; number: string },
  /** Which rows the rules skip: bought ones (NumNum also skips the ones it can't number, isLockedRow). */
  exempt: (row: AssemblyBomRow) => boolean = isExemptRow
): CatalogNode {
  const root: CatalogNode = { id: TOP_ASSEMBLY_ID, name: top.name, number: top.number, isAssembly: true, exempt: false, children: [] };
  const nodes = new Map<AssemblyBomRow, CatalogNode>();
  for (const r of rows) {
    nodes.set(r, { id: r.id, name: r.name, number: String(r.catalogNumber ?? ""), isAssembly: r.isAssembly, exempt: exempt(r), children: [] });
  }
  const assemblyNode = new Map<string, CatalogNode>();
  for (const [r, node] of nodes) if (r.isAssembly) assemblyNode.set(r.id, node);
  for (const [r, node] of nodes) {
    const parent = r.parentId === null ? root : assemblyNode.get(r.parentId);
    parent?.children.push(node);
  }
  return root;
}

/**
 * What would stop a work order from being created for this tree, by row ID
 * then column key - the checks CreatingWO runs on the website: catalog numbers
 * that follow the numbering rules (shared/util/parts/catalogNumbers.ts) for every made item,
 * and a material and engineer for every made part. Bought items (Part type
 * Standard or Purchased) are skipped. A vendor part left Regular can't be
 * fixed in its cells: its problem asks for its Part type instead. Problems with
 * the top assembly's own number are under TOP_ASSEMBLY_ID.
 */
export function findWorkOrderProblems(
  rows: AssemblyBomRow[],
  top: { name: string; number: string },
  /** Used by Publish BOM for a made part not in the database yet without an engineer ("" if none). */
  defaultEngineer: string,
  /** What else to do about one number on different parts (the BOM table offers "Combine anyway"). */
  sameNumberHint = tProblems("sameNumberHint"),
  /** Mirrored copies not answered yet (rows/mirrorCopies.ts): a problem on the name until they are. */
  mirrorPending: ReadonlySet<string> = new Set()
): Map<string, Map<string, string>> {
  const problems = new Map<string, Map<string, string>>();
  const add = (id: string, key: string, text: string) => {
    const byField = problems.get(id) ?? new Map<string, string>();
    if (!byField.has(key)) byField.set(key, text);
    problems.set(id, byField);
  };

  // Items the server wouldn't look up: shown from Onshape only (their saved data is unknown).
  for (const r of rows) {
    if (r.lookupProblem) {
      add(r.id, "name", tProblems("lookupProblem", { problem: r.lookupProblem }));
    }
  }

  // A mirrored copy of a bought item, not answered yet: whether it's merged is unknown.
  for (const r of rows) if (mirrorPending.has(r.id)) add(r.id, "name", tProblems("mirrorPending"));

  const root = catalogTreeOf(rows, top);
  // One catalog number on items with different names (or on an assembly and
  // another item): a mistake for the modeler to fix in Onshape (sameParts.ts).
  for (const group of findSameNumberGroups(rows)) {
    if (group.kind !== "conflict") continue;
    for (const item of group.items) {
      const others = itemsText(group.items.filter((o) => o !== item));
      add(
        item.id,
        "catalogNumber",
        tProblems("alsoUsedBy", { number: group.catalogNumber, others }) +
          (group.combinable && sameNumberHint ? tProblems("orHint", { hint: sameNumberHint }) : ".")
      );
    }
  }
  // A work order can be made from an assembly at any level (the open BOM is the
  // top): the website's rule. In the language shown (Web's parts.strings.ts;
  // the server keeps p.message, in English).
  for (const p of workOrderCatalogProblems(root)) add(p.id, "catalogNumber", catalogProblemText(p));

  // Made parts also need a material and an engineer.
  const seen = new Set<string>();
  for (const part of rows) {
    if (part.isAssembly || isExemptRow(part) || seen.has(part.id)) continue;
    seen.add(part.id);
    // From a vendor's library (its cells come from outside): bought, most likely.
    if (isExternalRow(part)) {
      add(part.id, "partType", tProblems("vendorPartType"));
      continue;
    }
    if (!String(part.material ?? "").trim()) add(part.id, "material", tProblems("needMaterial"));
    const engineer = String(part.engineer ?? "").trim();
    // Only a part not in the database yet gets the default engineer on Publish.
    if ((!engineer || engineer === STANDARD_PART_ENGINEER) && (part.source === "db" || !defaultEngineer)) {
      add(
        part.id,
        "engineer",
        part.source === "db" ? tProblems("needEngineer") : tProblems("needEngineerOrDefault")
      );
    }
  }
  return problems;
}
