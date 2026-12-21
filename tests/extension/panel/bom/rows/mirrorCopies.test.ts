import { describe, expect, it } from "vitest";
import type AssemblyBomRow from "../../../../../extension/panel/bom/models/assemblyBomRow";
import {
  applyMirrorAnswers,
  findMirrorCandidates,
  itemKeyOf,
  hasMirrorMarker,
  kitMirroredKey,
  markMirroredBought,
  mergedWithoutYes,
  mirrorQuestionKey,
  MAX_KEY_LENGTH,
  mirrorBase,
  mirrorShapeRows,
  openMirrorQuestions,
  unansweredMirrorRows,
  type MirrorAnswer,
} from "../../../../../extension/panel/bom/rows/mirrorCopies";
import { testRow } from "./testRows";

const keep = (r: AssemblyBomRow) => r;

/** A part with its own Onshape item (entityID = id). */
const part = (id: string, name: string, fields: Partial<AssemblyBomRow> = {}) => testRow({ id, entityID: id, name, ...fields });
const bought = (id: string, name: string, fields: Partial<AssemblyBomRow> = {}) => part(id, name, { vendor: "REV", partType: "purchased", ...fields });
const kit = (id: string, name: string, fields: Partial<AssemblyBomRow> = {}) =>
  testRow({ id, entityID: id, name, isAssembly: true, partType: "purchased", vendor: "REV", ...fields });

describe("mirrorBase", () => {
  it("takes a trailing Mirrored / Mirror off, in any form, and normalises", () => {
    expect(mirrorBase("Hex collar-Mirrored")).toBe("hex collar");
    expect(mirrorBase("Hex  collar_Mirrored")).toBe("hex collar");
    expect(mirrorBase("Hex collar (Mirrored)")).toBe("hex collar");
    expect(mirrorBase("Hex collar Mirror")).toBe("hex collar");
    expect(mirrorBase("Mirror bracket")).toBe("mirror bracket");
    expect(mirrorBase("Hex collar")).toBe("hex collar");
  });
});

describe("keys sent to the server", () => {
  const ALLOWED = /^[A-Za-z0-9_/,:.-]{1,2000}$/;

  it("keep to the server's characters, whatever the Onshape IDs hold", () => {
    const key = itemKeyOf(part("x", "A", { entityID: "J+D=/ q,é", configuration: "List=B" }));
    expect(key).toMatch(ALLOWED);
    expect(key).not.toBe(itemKeyOf(part("y", "A", { entityID: "J+D=/ q,e", configuration: "List=B" })));
  });

  it("a big kit's key is a hash, still the same for the same parts", () => {
    const rows = Array.from({ length: 60 }, (_, i) => part(`p${i}`, `P${i}`));
    const key = kitMirroredKey(rows);
    expect(key.length).toBeLessThanOrEqual(MAX_KEY_LENGTH);
    expect(key).toMatch(ALLOWED);
    expect(kitMirroredKey([...rows].reverse())).toBe(key);
    expect(kitMirroredKey(rows.slice(1))).not.toBe(key);
  });
});

describe("findMirrorCandidates", () => {
  it("asks about a mirrored copy of a bought part, not of a made one", () => {
    const collar = bought("collar", "Hex collar");
    const copy = part("collar-m", "Hex collar-Mirrored");
    const plate = part("plate", "Part 13");
    const plateCopy = part("plate-m", "Part 13-Mirrored");
    const made = part("bracket", "Bracket");
    const madeCopy = part("bracket-m", "Bracket-Mirrored");
    const found = findMirrorCandidates([collar, copy, plate, plateCopy, made, madeCopy], []);
    expect(found.map((c) => [c.kind, c.mirrored.map((m) => m.id), c.original.id])).toEqual([["part", ["collar-m"], "collar"]]);
  });

  it("standard content and parts marked standard are bought too; another row with the same name and shape is asked about", () => {
    const screw = part("screw", "Socket head", { isStandardContent: true });
    const bearing = part("bearing", "Bearing", { partType: "purchased" });
    const rows = [screw, bearing, part("s-m", "Socket head-Mirrored"), part("b-m", "Bearing-Mirrored"), bought("b2", "Bearing")];
    const shapes = new Map([
      ["bearing", "round"],
      ["b2", "round"],
    ]);
    expect(findMirrorCandidates(rows, [], shapes).map((c) => [c.mirrored[0].id, c.original.id])).toEqual([
      ["s-m", "screw"],
      ["b-m", "bearing"],
      ["b2", "bearing"],
    ]);
  });

  it("asks about a whole kit when the mirrored parts are exactly its insides, before the parts", () => {
    const k = kit("kit", "MAXPlanetary");
    const rows = [
      k,
      bought("in", "Input Slice", { parentId: "kit" }),
      bought("out", "Output Slice", { parentId: "kit", quantity: 2 }),
      bought("collar", "Hex collar"),
      part("collar-m", "Hex collar-Mirrored"),
      part("out-m", "Output Slice-Mirrored", { quantity: 2 }),
      part("in-m", "Input Slice-Mirrored"),
    ];
    const found = findMirrorCandidates(rows, []);
    expect(found.map((c) => [c.kind, c.mirrored.map((m) => m.id).sort(), c.original.id])).toEqual([
      ["kit", ["in-m", "out-m"], "kit"],
      ["part", ["collar-m"], "collar"],
    ]);
    expect(found[0].mirroredKey).toBe([itemKeyOf(rows[5]), itemKeyOf(rows[6])].sort().join(","));
  });

  it("asks part by part when the kit doesn't match exactly (a part missing or another quantity)", () => {
    const rows = [
      kit("kit", "MAXPlanetary"),
      bought("in", "Input Slice", { parentId: "kit" }),
      bought("out", "Output Slice", { parentId: "kit", quantity: 2 }),
      part("out-m", "Output Slice-Mirrored"),
      part("in-m", "Input Slice-Mirrored"),
    ];
    const found = findMirrorCandidates(rows, []);
    expect(found.map((c) => [c.kind, c.mirrored[0].id, c.original.id])).toEqual([
      ["part", "out-m", "out"],
      ["part", "in-m", "in"],
    ]);
  });

  it("pairs a name that is a kit's and a part's inside it with the part (Kraken)", () => {
    const rows = [kit("kraken", "Kraken X44"), bought("motor", "Kraken X44", { parentId: "kraken" }), part("motor-m", "Kraken X44-Mirrored")];
    const found = findMirrorCandidates(rows, []);
    expect(found.map((c) => [c.kind, c.original.id])).toEqual([["part", "motor"]]);
  });

  it("never asks about the insides of a bought kit (read-only); any name counts", () => {
    const rows = [
      kit("kit", "Gearbox"),
      bought("gear", "Gear", { parentId: "kit" }),
      part("gear-m", "Gear-Mirrored", { parentId: "kit" }),
      part("p1", "Part 1", { parentId: "kit" }),
      part("p1-m", "Part 1-Mirrored"),
    ];
    expect(findMirrorCandidates(rows, []).map((c) => [c.mirrored[0].id, c.original.id])).toEqual([["p1-m", "p1"]]);
  });

  it("an item used under two parents is one question", () => {
    const rows = [bought("collar", "Hex collar"), testRow({ id: "sub", isAssembly: true, name: "Arm" }), part("m", "Hex collar-Mirrored"), part("m", "Hex collar-Mirrored", { parentId: "sub" })];
    const found = findMirrorCandidates(rows, []);
    expect(found).toHaveLength(1);
    expect(found[0].mirrored.map((r) => r.parentId)).toEqual([null, "sub"]);
  });

  it("takes the saved answers; a kit's No asks its parts one by one, and an open kit holds them", () => {
    const rows = [kit("kit", "Gearbox"), bought("a", "A", { parentId: "kit" }), bought("b", "B", { parentId: "kit" }), part("a-m", "A-Mirrored"), part("b-m", "B-Mirrored")];
    const [open] = findMirrorCandidates(rows, []);
    expect(findMirrorCandidates(rows, []).map((c) => c.kind)).toEqual(["kit"]);
    expect([...unansweredMirrorRows([open])].map((r) => r.id).sort()).toEqual(["a-m", "b-m"]);

    const no: MirrorAnswer = { kind: "kit", mirrored: open.mirroredKey, original: open.originalKey, same: false };
    const afterNo = findMirrorCandidates(rows, [no]);
    expect(afterNo.map((c) => [c.kind, c.same])).toEqual([
      ["kit", false],
      ["part", undefined],
      ["part", undefined],
    ]);
    expect(openMirrorQuestions(afterNo).map((c) => c.mirrored[0].id)).toEqual(["a-m", "b-m"]);

    const yes = { ...no, same: true };
    expect(findMirrorCandidates(rows, [yes]).map((c) => [c.kind, c.same])).toEqual([["kit", true]]);
  });

  it("a part answer is per item, wherever it's used; another configuration is another item", () => {
    const rows = [bought("collar", "Hex collar"), part("m", "Hex collar-Mirrored"), part("m2", "Hex collar-Mirrored", { entityID: "m", configuration: "List_1=B" })];
    const [first] = findMirrorCandidates(rows, []);
    const answer: MirrorAnswer = { kind: "part", mirrored: first.mirroredKey, original: first.originalKey, same: false };
    expect(findMirrorCandidates(rows, [answer]).map((c) => [c.mirrored[0].id, c.same])).toEqual([
      ["m", false],
      ["m2", undefined],
    ]);
  });
});

describe("applyMirrorAnswers", () => {
  it("nothing answered yes: the same rows", () => {
    const rows = [bought("collar", "Hex collar"), part("m", "Hex collar-Mirrored")];
    expect(applyMirrorAnswers(rows, findMirrorCandidates(rows, []), keep)).toBe(rows);
  });

  it("a part's Yes: one part with the original's record, quantities added", () => {
    const collar = bought("collar", "Hex collar", { quantity: 2, source: "db", catalogNumber: "REV-21-2080" });
    const copy = part("m", "Hex collar-Mirrored", { quantity: 1 });
    const rows = [collar, part("plate", "Plate"), copy];
    const [c] = findMirrorCandidates(rows, []);
    const out = applyMirrorAnswers(rows, [{ ...c, same: true }], keep);
    expect(out.map((r) => [r.id, r.name, r.quantity])).toEqual([
      ["collar", "Hex collar", 3],
      ["plate", "Plate", 1],
    ]);
    expect(out[0].catalogNumber).toBe("REV-21-2080");
    expect(out[0].copies?.map((m) => m.id)).toEqual(["collar", "m"]);
  });

  it("a part's Yes under another parent: the original's record there, with the copy's quantity", () => {
    const rows = [
      kit("kraken", "Kraken X44"),
      bought("motor", "Kraken X44", { parentId: "kraken" }),
      part("motor-m", "Kraken X44-Mirrored", { quantity: 2 }),
    ];
    const [c] = findMirrorCandidates(rows, []);
    const out = applyMirrorAnswers(rows, [{ ...c, same: true }], keep);
    expect(out.map((r) => [r.id, r.parentId, r.quantity, r.vendor])).toEqual([
      ["kraken", null, 1, "REV"],
      ["motor", "kraken", 1, "REV"],
      ["motor", null, 2, "REV"],
    ]);
  });

  it("a kit's Yes: the mirrored parts go and the parent has one more kit", () => {
    const rows = [
      kit("kit", "Gearbox"),
      bought("a", "A", { parentId: "kit" }),
      bought("b", "B", { parentId: "kit" }),
      part("plate", "Plate"),
      part("a-m", "A-Mirrored"),
      part("b-m", "B-Mirrored"),
    ];
    const [c] = findMirrorCandidates(rows, []);
    const out = applyMirrorAnswers(rows, [{ ...c, same: true }], keep);
    expect(out.map((r) => [r.id, r.parentId, r.quantity])).toEqual([
      ["kit", null, 2],
      ["a", "kit", 1],
      ["b", "kit", 1],
      ["plate", null, 1],
    ]);
  });

  it("a kit's Yes under a parent without the kit: the kit is added there, where the copies were", () => {
    const rows = [
      testRow({ id: "arm", isAssembly: true, name: "Arm" }),
      part("plate", "Plate", { parentId: "arm" }),
      part("a-m", "A-Mirrored", { parentId: "arm" }),
      part("b-m", "B-Mirrored", { parentId: "arm" }),
      kit("kit", "Gearbox"),
      bought("a", "A", { parentId: "kit" }),
      bought("b", "B", { parentId: "kit" }),
    ];
    const [c] = findMirrorCandidates(rows, []);
    expect(c.kind).toBe("kit");
    const out = applyMirrorAnswers(rows, [{ ...c, same: true }], keep);
    expect(out.map((r) => [r.id, r.parentId, r.quantity])).toEqual([
      ["arm", null, 1],
      ["plate", "arm", 1],
      ["kit", "arm", 1],
      ["kit", null, 1],
      ["a", "kit", 1],
      ["b", "kit", 1],
    ]);
  });
});

/** The climb model on 2026-12-13: a mirrored MAXPlanetary kit (a sub-assembly) beside the bought one. */
const climbModel = () => [
  kit("max", "MAXPlanetary (REV)"),
  bought("slice", "MAXPlanetary 3:1 Slice", { parentId: "max" }),
  bought("brake", "REV MAXPlanetary Brake", { parentId: "max" }),
  testRow({ id: "max-m", entityID: "max-m", name: "MAXPlanetary (REV)-Mirrored", isAssembly: true, loaded: { partType: "regular" } }),
  part("slice-m", "MAXPlanetary 3:1 Slice-Mirrored", { parentId: "max-m" }),
  part("brake-m", "REV MAXPlanetary Brake-Mirrored", { parentId: "max-m" }),
  bought("collar", "Hex collar"),
  part("collar-m", "Hex collar-Mirrored"),
  part("p13", "Part 13"),
  part("p13-m", "Part 13-Mirrored"),
  part("p1", "Part 1", { partType: "purchased" }),
  part("p1b", "Part 1"),
];

describe("markMirroredBought (<bought name>-Mirrored = bought, 2026-12-13)", () => {
  it("marks mirrored copies of bought items, parts and sub-assemblies, as an unpublished change", () => {
    const out = markMirroredBought(climbModel());
    const marked = out.filter((r) => r.partTypeFromMirror).map((r) => r.id);
    expect(marked).toEqual(["max-m", "collar-m"]);
    const kitRow = out.find((r) => r.id === "max-m")!;
    expect(kitRow.partType).toBe("standard");
    expect(kitRow.modified).toContain("partType");
  });

  it("leaves the insides of a mirrored kit as its insides, made originals, and a plain same name alone", () => {
    const out = markMirroredBought(climbModel());
    for (const id of ["slice-m", "brake-m", "p13-m", "p1b"]) expect(out.find((r) => r.id === id)!.partType ?? "regular").toBe("regular");
  });

  it("nothing to mark: the same rows", () => {
    const rows = [bought("collar", "Hex collar"), part("plate", "Plate")];
    expect(markMirroredBought(rows)).toBe(rows);
    expect(hasMirrorMarker("Hex collar-Mirrored")).toBe(true);
    expect(hasMirrorMarker("Mirrored")).toBe(false);
  });
});

describe("a mirrored sub-assembly of a bought kit", () => {
  it("is asked about as a kit (kits first); its insides aren't asked about once it's marked", () => {
    const rows = markMirroredBought(climbModel());
    const found = findMirrorCandidates(rows, [], new Map([["p1b", "rod"], ["p1", "rod"]]));
    expect(found.map((c) => [c.kind, c.mirrored.map((m) => m.id), c.original.id])).toEqual([
      ["kit", ["max-m"], "max"],
      ["part", ["collar-m"], "collar"],
      ["part", ["p1b"], "p1"],
    ]);
  });

  it("two parts both called \"Part 1\" with different or unknown shapes: no question (the user's rule, 2026-12-13)", () => {
    const rows = markMirroredBought(climbModel());
    const asked = (shapes?: Map<string, string>) => findMirrorCandidates(rows, [], shapes).some((c) => c.mirrored.some((m) => m.id === "p1b"));
    expect(asked(new Map([["p1b", "cylinder"], ["p1", "thin rod"]]))).toBe(false);
    expect(asked(new Map([["p1b", "cylinder"]]))).toBe(false);
    expect(asked(new Map([["p1b", ""], ["p1", ""]]))).toBe(false);
    expect(asked()).toBe(false);
    expect(asked(new Map([["p1b", "rod"], ["p1", "rod"]]))).toBe(true);
  });

  it("a sub-assembly with a bought kit's plain name (no marker, no shape): no question", () => {
    const rows = [kit("max", "MAXPlanetary (REV)"), testRow({ id: "max2", entityID: "max2", name: "MAXPlanetary (REV)", isAssembly: true })];
    expect(findMirrorCandidates(rows, [], new Map([["max", "x"], ["max2", "x"]]))).toEqual([]);
  });

  it("the shapes read: only plain same names and their bought originals; marked copies need none", () => {
    const rows = markMirroredBought(climbModel());
    expect(mirrorShapeRows(rows).map((r) => r.id).sort()).toEqual(["p1", "p1b"]);
    expect(mirrorShapeRows(rows.filter((r) => r.id !== "p1b"))).toEqual([]);
  });

  it("Yes: each use becomes one more of the kit, and its insides go", () => {
    const rows = [
      testRow({ id: "arm", entityID: "arm", isAssembly: true, name: "Arm" }),
      ...markMirroredBought(climbModel()).map((r) => (r.id === "max-m" ? { ...r, quantity: 2 } : r)),
      testRow({ id: "max-m", entityID: "max-m", name: "MAXPlanetary (REV)-Mirrored", isAssembly: true, partType: "purchased", parentId: "arm" }),
    ];
    const [c] = findMirrorCandidates(rows, []);
    expect(c.mirrored.map((m) => m.parentId)).toEqual([null, "arm"]);
    const out = applyMirrorAnswers(rows, [{ ...c, same: true }], keep);
    expect(out.filter((r) => r.id === "max").map((r) => [r.parentId, r.quantity])).toEqual([
      [null, 3],
      ["arm", 1],
    ]);
    expect(out.some((r) => r.id === "max-m" || r.parentId === "max-m")).toBe(false);
    expect(out.filter((r) => r.parentId === "max").map((r) => r.id)).toEqual(["slice", "brake"]);
  });

  it("No: it stays, as its own bought kit", () => {
    const rows = markMirroredBought(climbModel());
    const [c] = findMirrorCandidates(rows, []);
    const answer: MirrorAnswer = { kind: "kit", mirrored: c.mirroredKey, original: c.originalKey, same: false };
    const again = findMirrorCandidates(rows, [answer]);
    expect(again[0].same).toBe(false);
    expect(applyMirrorAnswers(rows, again, keep).some((r) => r.id === "max-m")).toBe(true);
  });
});

describe("separate until a Yes (the user's rule, 2026-12-13)", () => {
  const answerOf = (c: { kind: "part" | "kit"; mirroredKey: string; originalKey: string }, same: boolean): MirrorAnswer => ({
    kind: c.kind,
    mirrored: c.mirroredKey,
    original: c.originalKey,
    same,
  });

  it("unanswered, No, skipped or put off: nothing is merged, hidden or folded", () => {
    const rows = markMirroredBought(climbModel());
    const open = findMirrorCandidates(rows, []);
    expect(applyMirrorAnswers(rows, open, keep)).toBe(rows);
    const no = findMirrorCandidates(rows, open.map((c) => answerOf(c, false)));
    expect(applyMirrorAnswers(rows, no, keep)).toBe(rows);
  });

  it("a merge is marked with its question, and noticed once its Yes is gone", () => {
    const rows = markMirroredBought(climbModel());
    const open = findMirrorCandidates(rows, []);
    const yes = open.map((c) => answerOf(c, true));
    const merged = applyMirrorAnswers(rows, findMirrorCandidates(rows, yes), keep);
    const kitKey = mirrorQuestionKey(open[0]);
    const collarKey = mirrorQuestionKey(open[1]);
    expect(merged.find((r) => r.id === "max" && r.parentId === null)?.mirrorMerged).toEqual([kitKey]);
    expect(merged.find((r) => r.id === "collar")?.mirrorMerged).toEqual([collarKey]);
    expect(mergedWithoutYes(merged, yes)).toBe(false);
    // The collar's Yes taken back (here, or by a teammate): read again.
    expect(mergedWithoutYes(merged, yes.filter((a) => a.mirrored !== open[1].mirroredKey))).toBe(true);
    expect(mergedWithoutYes(merged, [])).toBe(true);
    expect(mergedWithoutYes(rows, [])).toBe(false);
  });
});
