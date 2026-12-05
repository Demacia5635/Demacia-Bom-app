import { describe, expect, it } from "vitest";
import { layoutTreeInput } from "../../../../../shared/tree/assemblyTreeLayout";
import { treeInputFromRows } from "../../../../../extension/panel/bom/rows/panelTree";
import { testRow } from "./testRows";

const root = { name: "Robot", catalogNumber: "2301-0000", imageSrc: "top.png" };

describe("treeInputFromRows", () => {
  it("builds the tree from the panel's flat rows, the top assembly's items having no parent", () => {
    const rows = [
      testRow({ id: "A", isAssembly: true, catalogNumber: "2301-1000", name: "Intake", quantity: 2, avatar: "a.png" }),
      testRow({ id: "p1", parentId: "A", catalogNumber: "2301-1001" }),
      testRow({ id: "screw", parentId: "A", name: "M5 screw", isStandardContent: true, quantity: 4 }),
      testRow({ id: "top-part", catalogNumber: "2301-0001" }),
    ];
    const tree = treeInputFromRows(rows, root);
    expect(tree).toMatchObject({ catalogNumber: "2301-0000", name: "Robot", imageSrc: "top.png" });
    expect(tree.parts.map((p) => p.catalogNumber)).toEqual(["2301-0001"]);
    expect(tree.subs).toHaveLength(1);
    expect(tree.subs[0]).toMatchObject({ id: "A", catalogNumber: "2301-1000", quantity: 2, imageSrc: "a.png", bought: false });
    expect(tree.subs[0].parts.map((p) => [p.id, p.purchased, p.quantity])).toEqual([
      ["p1", false, 1],
      ["screw", true, 4],
    ]);
  });

  it("shows a shared sub-assembly's contents under each use, and doesn't open marked or looping ones", () => {
    const rows = [
      testRow({ id: "A", isAssembly: true }),
      testRow({ id: "B", isAssembly: true }),
      testRow({ id: "S", parentId: "A", isAssembly: true }),
      testRow({ id: "S", parentId: "B", isAssembly: true }),
      testRow({ id: "s1", parentId: "S" }),
      testRow({ id: "bought", parentId: "A", isAssembly: true, markedStandard: true }),
      testRow({ id: "A", parentId: "S", isAssembly: true }), // S contains A, which contains S
    ];
    const tree = treeInputFromRows(rows, root);
    const [a, b] = tree.subs;
    const sUnderA = a.subs.find((s) => s.id === "S")!;
    const sUnderB = b.subs.find((s) => s.id === "S")!;
    expect(sUnderA.parts.map((p) => p.id)).toEqual(["s1"]);
    expect(sUnderB.parts.map((p) => p.id)).toEqual(["s1"]);
    expect(a.subs.find((s) => s.id === "bought")).toMatchObject({ bought: true, parts: [], subs: [] });
    // The loop stops: A inside S (inside A) isn't opened again.
    expect(sUnderA.subs.find((s) => s.id === "A")).toMatchObject({ parts: [], subs: [] });
    // And it lays out.
    expect(layoutTreeInput(tree).boxes.length).toBeGreaterThan(4);
  });
});
