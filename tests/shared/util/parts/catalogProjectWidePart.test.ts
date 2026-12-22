import { describe, expect, it } from "vitest";
import { checkCatalogTree, isProjectWidePart, parseCatalogNumber, type CatalogNode } from "../../../../shared/util/parts/catalogNumbers";

const asm = (id: string, number: string, children: CatalogNode[] = []): CatalogNode => ({ id, name: id, number, isAssembly: true, exempt: false, children });
const part = (id: string, number: string): CatalogNode => ({ id, name: id, number, isAssembly: false, exempt: false, children: [] });
const codes = (root: CatalogNode) => checkCatalogTree(root).map((p) => `${p.id}:${p.code}`);
const wide = (n: string) => isProjectWidePart(parseCatalogNumber(n)!);

describe("AABB-000x: project-wide parts", () => {
  it("isProjectWidePart is true only for -0001 to -0009", () => {
    expect(["2603-0001", "2603-0002", "2603-0009"].map(wide)).toEqual([true, true, true]);
    expect(["2603-0000", "2603-0010", "2603-0011", "2603-1001", "2603-1101"].map(wide)).toEqual([false, false, false, false, false]);
  });

  it("fits in any assembly of the project, at any level", () => {
    const root = asm("top", "2603-0000", [asm("a", "2603-1000", [asm("b", "2603-1100", [part("w", "2603-0002")]), part("w", "2603-0002")]), part("w", "2603-0002")]);
    expect(codes(root)).toEqual([]);
  });

  it("also under an AABB-C000 top", () => {
    expect(codes(asm("top", "2603-1000", [part("p", "2603-0003")]))).toEqual([]);
  });

  it("the other rules still apply", () => {
    // Another project's number.
    expect(codes(asm("top", "2603-1000", [part("p", "2604-0002")]))).toEqual(["p:wrongProject"]);
    // Used by two different items.
    expect(codes(asm("top", "2603-1000", [part("p", "2603-0002"), part("q", "2603-0002")]))).toEqual(expect.arrayContaining(["p:duplicate", "q:duplicate"]));
    // Ends in 0: that's an assembly number.
    expect(codes(asm("top", "2603-1000", [part("z", "2603-0010")]))).toEqual(expect.arrayContaining(["z:partEndsInZero"]));
    // An assembly can't use it.
    expect(codes(asm("top", "2603-0000", [asm("x", "2603-0002")])).some((c) => c.startsWith("x:"))).toBe(true);
    // A part next to it still has to fit.
    expect(codes(asm("top", "2603-1000", [part("p", "2603-0002"), part("out", "2603-2001")]))).toEqual(["out:partOutsideRange"]);
  });
});
