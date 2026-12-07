import { checkCatalogTree, type CatalogNode, type CatalogProblem } from "../../../../shared/util/parts/catalogNumbers";

/**
 * The catalog-number problems that stop a work order: every rule of
 * checkCatalogTree, except that a work order can be made from an assembly at
 * any level (the user's decision, 2026-12-07: e.g. 2710-4200, not only
 * AABB-0000 / AABB-C000). The top's number must still be an assembly number
 * (ending in 0); its insides are checked against its own level.
 */
export function workOrderCatalogProblems(root: CatalogNode): CatalogProblem[] {
  return checkCatalogTree(root).filter((p) => !(p.code === "topWrongLevel" && p.id === root.id && /0$/.test(p.vars.number ?? "")));
}
