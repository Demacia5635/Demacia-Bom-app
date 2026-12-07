import { describe, expect, it } from "vitest";
import { checkCatalogTree, type CatalogNode } from "../../../../../shared/util/parts/catalogNumbers";
import { workOrderCatalogProblems } from "../../../../../web/pages/bom/workOrderForm/workOrderCatalog";

const asm = (id: string, number: string, children: CatalogNode[] = []): CatalogNode => ({ id, name: id, number, isAssembly: true, exempt: false, children });
const part = (id: string, number: string): CatalogNode => ({ id, name: id, number, isAssembly: false, exempt: false, children: [] });
const codes = (root: CatalogNode) => workOrderCatalogProblems(root).map((p) => `${p.id}:${p.code}`);

describe("workOrderCatalogProblems: a work order from any assembly level", () => {
  it("a level-2 assembly (2710-4200, the live case) is a valid top for a work order", () => {
    const root = asm("root", "2710-4200", [asm("sub", "2710-4210", [part("p1", "2710-4211")]), part("p2", "2710-4201")]);
    // The BOM extension's check still says it isn't a project's top…
    expect(checkCatalogTree(root).map((p) => p.code)).toEqual(["topWrongLevel"]);
    // …but it doesn't stop a work order.
    expect(codes(root)).toEqual([]);
  });

  it("a level-3 assembly too", () => {
    expect(codes(asm("root", "2710-4210", [part("p", "2710-4212")]))).toEqual([]);
  });

  it("keeps every other rule, checked against the top's own level", () => {
    const root = asm("root", "2710-4200", [part("out", "2710-5001"), asm("deep", "2710-4211"), part("zero", "2710-4220")]);
    expect(codes(root)).toEqual(["out:partOutsideRange", "deep:assemblyNotEndInZero", "zero:partEndsInZero"]);
  });

  it("the top must still be an assembly number (ending in 0)", () => {
    expect(codes(asm("root", "2710-4201"))).toEqual(["root:topWrongLevel"]);
    expect(codes(asm("root", ""))).toEqual(["root:topMissing"]);
  });

  it("a project's top (AABB-C000 / AABB-0000) is unchanged", () => {
    const root = asm("root", "2710-4000", [part("p", "2710-4001")]);
    expect(codes(root)).toEqual(checkCatalogTree(root).map((p) => `${p.id}:${p.code}`));
  });
});
