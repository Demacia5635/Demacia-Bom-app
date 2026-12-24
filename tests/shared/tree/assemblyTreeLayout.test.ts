import { describe, expect, it } from "vitest";
import type { BomTree } from "../../../shared/util/bom/bomTree";
import type { BomModel, PartModel } from "../../../shared/util/misc/models";
import { BOX_BORDER, BOX_H, BOX_H_IMAGE, BOX_IMAGE, BOX_IMAGE_GAP, BOX_LINE_NAME, BOX_LINE_NUMBER, BOX_PAD_X, BOX_PAD_Y, BOX_W, fitZoomFor, layoutTreeInput, PART_IMAGE, treeInputFromBomTree, PART_IMAGE_GAP, type LayoutOptions, type TreeLayout } from "../../../shared/tree/assemblyTreeLayout";

/** The website's diagram of a database tree (as AssemblyTreePage builds it). */
const layoutTree = (tree: Parameters<typeof treeInputFromBomTree>[0], options: LayoutOptions = {}): TreeLayout => layoutTreeInput(treeInputFromBomTree(tree), options);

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
    // Each assembly's parts in number order, standard parts last.
    expect(layout.parts.map((p) => p.catalogNumber || p.name)).toEqual(["2301-1101", "2301-1001", "2301-2001", "2301-2002", "M5 screw", "2301-0001", "2301-0002"]);
    // A name equal to the number isn't repeated.
    expect(layout.boxes[0].name).toBe("");
    expect(layout.parts.find((p) => p.catalogNumber === "2301-2002")?.quantity).toBe(2);
  });

  it("hides standard parts when asked", () => {
    expect(layoutTree(tree, { hidePurchased: true }).parts.some((p) => p.purchased)).toBe(false);
    expect(layoutTree(tree).parts.filter((p) => p.purchased)).toHaveLength(1);
  });

  it("puts children below their box and a leaf's parts on a line under it", () => {
    const layout = layoutTree(tree);
    const box = (n: string) => layout.boxes.find((b) => b.catalogNumber === n)!;
    expect(box("2301-1000").y).toBeGreaterThan(box("2301-0000").y + BOX_H);
    expect(box("2301-1100").y).toBeGreaterThan(box("2301-1000").y + BOX_H);
    const p = layout.parts.find((x) => x.catalogNumber === "2301-2001")!;
    expect(p.y).toBeGreaterThanOrEqual(box("2301-2000").y + BOX_H);
    expect(p.x).toBeGreaterThan(box("2301-2000").x);
    // Boxes in a row don't overlap.
    const row = layout.boxes.filter((b) => b.y === box("2301-1000").y).sort((a, b) => a.x - b.x);
    for (let i = 1; i < row.length; i++) expect(row[i].x).toBeGreaterThanOrEqual(row[i - 1].x + row[i - 1].w);
    expect(layout.width).toBeGreaterThanOrEqual(Math.max(...layout.boxes.map((b) => b.x + b.w)));
  });

  it("doesn't open bought or missing assemblies, or one that contains itself", () => {
    const loop = bom("L", ["L", "gone", "buy"], []);
    const buy = bom("buy", [], ["2301-0001"], { partType: "purchased" });
    const layout = layoutTree(treeOf(loop, [buy], parts));
    expect(layout.boxes.map((b) => [b.bomId, b.bought, b.missing])).toEqual([
      ["L", false, false],
      ["buy", true, false],
      ["L", false, false],
      ["gone", false, true],
    ]);
    expect(layout.parts).toHaveLength(0);
  });

  it("centres each box over its sub-assemblies", () => {
    const layout = layoutTree(tree);
    const box = (n: string) => layout.boxes.find((b) => b.catalogNumber === n)!;
    const cx = (n: string) => box(n).x + box(n).w / 2;
    expect(cx("2301-1000")).toBeCloseTo((cx("2301-1100") + cx("2301-1200")) / 2);
    expect(cx("2301-0000")).toBeCloseTo((cx("2301-1000") + cx("2301-3000")) / 2);
  });

  it("puts a sub-assembly's parts beside its row and the top's parts below everything", () => {
    const layout = layoutTree(tree);
    const box = (n: string) => layout.boxes.find((b) => b.catalogNumber === n)!;
    const part = (n: string) => layout.parts.find((p) => p.catalogNumber === n)!;
    // 2301-1000's part: left of its sub-assemblies, level with their connector.
    expect(part("2301-1001").x + part("2301-1001").w).toBeLessThan(box("2301-1100").x);
    expect(part("2301-1001").y).toBeLessThan(box("2301-1100").y);
    // The top's parts: below every box and every other part.
    const top = ["2301-0001", "2301-0002"].map(part);
    const others = layout.parts.filter((p) => !top.includes(p));
    const lowest = Math.max(...layout.boxes.map((b) => b.y + b.h), ...others.map((p) => p.y + p.h));
    for (const p of top) expect(p.y).toBeGreaterThanOrEqual(lowest);
  });

  it("never overlaps boxes, labels or images, with any options", () => {
    const longName = "A very long part name that goes on and on, with a size 1/2\" x 3/4\"";
    const named = treeOf(
      { ...top, name: "The whole robot with a long name", avatarID: "driveFileId0123" },
      [a1, a2, a3, s1, s2].map((b) => ({ ...b, name: `${b.id} ${longName}`, avatarID: "driveFileId0123" })),
      parts.map((p) => ({ ...p, name: `${p.id} ${longName}`, avatarID: "driveFileId0123" }))
    );
    const rects = (layout: TreeLayout) => [
      ...layout.boxes.map((b) => ({ x: b.x, y: b.y, w: b.w, h: b.h })),
      ...layout.parts.map((p) => ({ x: p.x, y: p.y, w: p.w + (p.imageSrc ? PART_IMAGE_GAP + PART_IMAGE : 0), h: p.h })),
    ];
    for (const longNames of [false, true]) {
      for (const assemblyImages of [false, true]) {
        for (const partImages of [false, true]) {
          const options: LayoutOptions = { longNames, assemblyImages, partImages };
          const layout = layoutTree(named, options);
          const all = rects(layout);
          for (let i = 0; i < all.length; i++) {
            const a = all[i];
            expect(a.x + a.w, JSON.stringify(options)).toBeLessThanOrEqual(layout.width + 0.001);
            for (let j = i + 1; j < all.length; j++) {
              const b = all[j];
              const overlap = a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
              expect(overlap, `${JSON.stringify(options)} ${i} ${j}`).toBe(false);
            }
          }
          if (partImages) expect(layout.parts.every((p) => p.imageSrc)).toBe(true);
          if (assemblyImages) expect(layout.boxes.every((b) => b.imageSrc)).toBe(true);
        }
      }
    }
  });
});

describe("fitZoomFor", () => {
  it("is 1 (100% is the same, not shown) when the whole tree fits", () => {
    expect(fitZoomFor(800, 600)).toBe(1);
    expect(fitZoomFor(600, 600)).toBe(1);
  });

  it("is less than 1 for a tree wider than the space, rounded down, at least 10%", () => {
    expect(fitZoomFor(300, 1000)).toBe(0.3);
    expect(fitZoomFor(333, 1000)).toBe(0.33);
    expect(fitZoomFor(10, 1000)).toBe(0.1);
  });
});

describe("assembly boxes fit what they hold", () => {
  // 7 px per character: the name below is wider than the smallest box.
  const measure = (text: string) => text.length * 7;
  const longName = "BOM : 9901-0000 main robot frame, welded and painted";
  const root = bom("9901-0000", [], [], { name: longName, driveFileId: "driveFileId0001" });
  const small = treeOf(root, [], []);

  it("is tall enough for both text lines, and for the image, inside its padding and border", () => {
    const inside = (h: number) => h - 2 * (BOX_PAD_Y + BOX_BORDER);
    expect(inside(BOX_H)).toBeGreaterThanOrEqual(BOX_LINE_NUMBER + BOX_LINE_NAME);
    expect(inside(BOX_H_IMAGE)).toBeGreaterThanOrEqual(Math.max(BOX_IMAGE, BOX_LINE_NUMBER + BOX_LINE_NAME));
    const box = layoutTree(small, { assemblyImages: true, measure }).boxes[0];
    expect(box.h).toBe(BOX_H_IMAGE);
  });

  it("with long names, is wide enough for its longest line, the image and the padding", () => {
    const box = layoutTree(small, { longNames: true, assemblyImages: true, measure }).boxes[0];
    expect(box.imageSrc).toBeTruthy();
    expect(box.w).toBeGreaterThanOrEqual(2 * (BOX_PAD_X + BOX_BORDER) + BOX_IMAGE + BOX_IMAGE_GAP + measure(longName));
  });

  it("is never narrower than now", () => {
    const tiny = treeOf(bom("1", [], [], { name: "" }), [], []);
    expect(layoutTree(tiny, { longNames: true, measure }).boxes[0].w).toBe(BOX_W);
  });
});

describe("problems (the panel's row problems on the diagram)", () => {
  const part = (id: string, problem?: string) => ({ id, catalogNumber: `9901-11${id}`, name: `Part ${id}`, quantity: 1, purchased: false, imageSrc: "", ...(problem !== undefined ? { problem } : {}) });
  const input = (withProblems: boolean) => ({
    id: "root",
    catalogNumber: "9901-1000",
    name: "Demo assembly",
    quantity: 1,
    bought: false,
    missing: false,
    imageSrc: "",
    parts: [part("01", withProblems ? "No material." : undefined), part("02")],
    subs: [{ id: "sub", catalogNumber: "9901-1100", name: "Demo sub", quantity: 1, bought: false, missing: false, imageSrc: "", ...(withProblems ? { problem: "Wrong level." } : {}), parts: [part("03")], subs: [] }],
  });

  it("without them, nothing changes: no problem anywhere", () => {
    const layout = layoutTreeInput(input(false));
    expect([...layout.boxes, ...layout.parts].every((x) => x.problem === "")).toBe(true);
  });

  it("a part's problem adds room for its icon; a box keeps its size (the badge sits on its corner)", () => {
    const plain = layoutTreeInput(input(false));
    const marked = layoutTreeInput(input(true));
    const p = (l: TreeLayout, id: string) => l.parts.find((x) => x.partId === id)!;
    const b = (l: TreeLayout, id: string) => l.boxes.find((x) => x.bomId === id)!;
    expect(p(marked, "01").problem).toBe("No material.");
    expect(p(marked, "01").w).toBe(p(plain, "01").w + 16);
    expect(p(marked, "02")).toMatchObject({ problem: "", w: p(plain, "02").w });
    expect(b(marked, "sub")).toMatchObject({ problem: "Wrong level.", w: b(plain, "sub").w, h: b(plain, "sub").h });
  });

  it("a blank problem is none", () => {
    const layout = layoutTreeInput({ ...input(false), problem: "   " });
    expect(layout.boxes[0].problem).toBe("");
  });
});

describe("Hide bought/standard parts: whole bought sub-assemblies too", () => {
  const part = (id: string, purchased = false) => ({ id, catalogNumber: purchased ? "" : `9901-30${id}`, name: `Part ${id}`, quantity: 1, purchased, imageSrc: "" });
  const sub = (id: string, bought: boolean, parts: ReturnType<typeof part>[], subs: never[] = []) => ({ id, catalogNumber: bought ? "" : `9901-3${id}0`, name: id, quantity: 2, bought, missing: false, imageSrc: "", parts, subs });
  // As the panel draws it (bought assemblies with their insides): a motor and a bearing bought whole.
  const input = {
    id: "root", catalogNumber: "9901-3000", name: "Demo 3000", quantity: 1, bought: false, missing: false, imageSrc: "",
    parts: [part("01"), part("nut", true)],
    subs: [sub("motor", true, [part("m1"), part("m2")]), sub("bearing", true, [part("b1")]), sub("10", false, [part("11")])],
  };

  it("leaves out a bought sub-assembly and everything in it", () => {
    const layout = layoutTreeInput(input, { hidePurchased: true });
    expect(layout.boxes.map((b) => b.bomId)).toEqual(["root", "10"]);
    expect(layout.parts.map((p) => p.partId).sort()).toEqual(["01", "11"]);
  });

  it("counts what it left out: bought parts and bought sub-assemblies (not their insides)", () => {
    expect(layoutTreeInput(input, { hidePurchased: true }).hidden).toBe(3);
    expect(layoutTreeInput(input).hidden).toBe(0);
  });

  it("unticked, the bought sub-assemblies are drawn (dashed) with their insides", () => {
    const layout = layoutTreeInput(input);
    expect(layout.boxes.filter((b) => b.bought).map((b) => b.bomId)).toEqual(["bearing", "motor"]);
    expect(layout.parts.map((p) => p.partId)).toEqual(expect.arrayContaining(["m1", "m2", "b1", "nut"]));
  });
});

describe("Hide bought/standard parts on the website's database tree", () => {
  it("a bought sub-assembly (part type Purchased) is left out and counted", () => {
    const top = bom("9901-4000", ["motor-bom"], ["9901-4001"]);
    const motor = bom("motor-bom", [], [], { catalogNumber: "", partType: "purchased" } as Partial<BomModel>);
    const t = treeOf(top, [motor], [part("9901-4001")]);
    const layout = layoutTree(t, { hidePurchased: true });
    expect(layout.boxes.map((b) => b.bomId)).toEqual(["9901-4000"]);
    expect(layout.hidden).toBe(1);
  });
});
