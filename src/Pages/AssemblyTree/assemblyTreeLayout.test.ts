import { describe, expect, it } from "vitest";
import type { BomTree } from "../../util/bomTree";
import type { BomModel, PartModel } from "../../util/Models";
import { BOX_H, BOX_W, layoutTree } from "./assemblyTreeLayout";

const bom = (id: string, subs: string[], parts: string[], extra: Partial<BomModel> = {}): BomModel => ({
  id,
  name: id,
  catalogNumber: id,
  subAssemblies: subs.map((bomID) => ({ bomID, quantity: 1 })),
  parts: parts.map((partID) => ({ partID, quantity: partID.endsWith("2") ? 2 : 1 })),
  ...extra,
});
const part = (id: string, extra: Partial<PartModel> = {}) => ({ id, name: id, catalogNumber: id, ...extra }) as PartModel;

function treeOf(root: BomModel, boms: BomModel[], parts: PartModel[]): BomTree {
  return { rootId: root.id, root, boms: new Map(boms.map((b) => [b.id, b])), parts: new Map(parts.map((p) => [p.id, p])) };
}

// Shaped like the reference: a top with three assemblies, one with sub-assemblies.
const top = bom("2301-0000", ["2301-3000", "2301-1000", "2301-2000"], ["2301-0002", "2301-0001"]);
const a1 = bom("2301-1000", ["2301-1100", "2301-1200"], ["2301-1001"]);
const a2 = bom("2301-2000", [], ["2301-2001", "2301-2002"]);
const a3 = bom("2301-3000", [], []);
const s1 = bom("2301-1100", [], ["2301-1101"]);
const s2 = bom("2301-1200", [], []);
const parts = ["2301-0001", "2301-0002", "2301-1001", "2301-2001", "2301-2002", "2301-1101"].map((id) => part(id));
parts.push(part("screw", { name: "M5 screw", catalogNumber: "", isStandardContent: true }));
a2.parts.push({ partID: "screw", quantity: 4 });
const tree = treeOf(top, [a1, a2, a3, s1, s2], parts);

describe("layoutTree", () => {
  it("draws every assembly as a box and every part as a label, in catalog-number order", () => {
    const layout = layoutTree(tree);
    expect(layout.boxes.map((b) => b.catalogNumber)).toEqual(["2301-0000", "2301-1000", "2301-1100", "2301-1200", "2301-2000", "2301-3000"]);
    expect(layout.parts.map((p) => p.catalogNumber || p.name)).toEqual(["2301-0001", "2301-0002", "2301-1001", "2301-1101", "2301-2001", "2301-2002", "M5 screw"]);
    // A name equal to the number isn't repeated.
    expect(layout.boxes[0].name).toBe("");
    expect(layout.parts.find((p) => p.catalogNumber === "2301-2002")?.quantity).toBe(2);
  });

  it("hides standard parts when asked", () => {
    expect(layoutTree(tree, { hidePurchased: true }).parts.some((p) => p.purchased)).toBe(false);
    expect(layoutTree(tree).parts.filter((p) => p.purchased)).toHaveLength(1);
  });

  it("puts children below their box and parts on a line under it, with nothing overlapping", () => {
    const layout = layoutTree(tree);
    const box = (n: string) => layout.boxes.find((b) => b.catalogNumber === n)!;
    expect(box("2301-1000").y).toBeGreaterThan(box("2301-0000").y + BOX_H);
    expect(box("2301-1100").y).toBeGreaterThan(box("2301-1000").y + BOX_H);
    const p = layout.parts.find((x) => x.catalogNumber === "2301-1001")!;
    expect(p.y).toBeGreaterThanOrEqual(box("2301-1000").y + BOX_H);
    expect(p.x).toBeGreaterThan(box("2301-1000").x);
    // Boxes in a row don't overlap.
    const row = layout.boxes.filter((b) => b.y === box("2301-1000").y).sort((a, b) => a.x - b.x);
    for (let i = 1; i < row.length; i++) expect(row[i].x).toBeGreaterThanOrEqual(row[i - 1].x + BOX_W);
    expect(layout.width).toBeGreaterThanOrEqual(Math.max(...layout.boxes.map((b) => b.x + BOX_W)));
  });

  it("doesn't open bought or missing assemblies, or one that contains itself", () => {
    const loop = bom("L", ["L", "gone", "buy"], []);
    const buy = bom("buy", [], ["2301-0001"], { vendor: "AndyMark" });
    const layout = layoutTree(treeOf(loop, [buy], parts));
    expect(layout.boxes.map((b) => [b.bomId, b.bought, b.missing])).toEqual([
      ["L", false, false],
      ["buy", true, false],
      ["L", false, false],
      ["gone", false, true],
    ]);
    expect(layout.parts).toHaveLength(0);
  });
});
