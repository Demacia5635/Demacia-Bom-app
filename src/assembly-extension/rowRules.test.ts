import { describe, expect, it } from "vitest";
import { fileRuleForMaterial, hasNoRevision, initialFileChoice, materialEditedParts, needsCatalogNumber, revisionChange, revisionLabel } from "./rowRules";
import { testRow } from "./testRows";

describe("materialEditedParts", () => {
  it("finds parts whose material changed, not assemblies or other edits", () => {
    const a = testRow({ id: "a", material: "" });
    const b = testRow({ id: "b", material: "Aluminum" });
    const asm = testRow({ id: "s", isAssembly: true, material: "" });
    const after = [{ ...a, material: "Polycarbonate" }, { ...b, name: "renamed" }, { ...asm, material: "Steel" }];
    expect(materialEditedParts([a, b, asm], after).map((r) => r.id)).toEqual(["a"]);
    // "aluminum " vs "aluminum": the same material.
    expect(materialEditedParts([b], [{ ...b, material: "Aluminum " }])).toEqual([]);
  });
});

describe("initialFileChoice", () => {
  const parasolid = { wantStl: false, wantParasolid: true };

  it("ticks Parasolid only for polycarbonate", () => {
    for (const m of ["Polycarbonate", "polycarbonate (clear)", "Lexan", "PC"]) expect(fileRuleForMaterial(m)).toEqual(parasolid);
    expect(initialFileChoice(null, "Polycarbonate", false)).toEqual(parasolid);
  });

  it("uses the material's rule for a saved part with no choice, even if it has an old STL", () => {
    expect(initialFileChoice({ stlLink: "old-stl" }, "Polycarbonate", false)).toEqual(parasolid);
  });

  it("keeps a choice saved in the database", () => {
    expect(initialFileChoice({ wantStl: true, wantParasolid: false }, "Polycarbonate", false)).toEqual({ wantStl: true, wantParasolid: false });
  });

  it("falls back to the files a part has for a material with no rule, and none for bought parts", () => {
    expect(initialFileChoice({ stlLink: "s" }, "Wood", false)).toEqual({ wantStl: true, wantParasolid: false });
    expect(initialFileChoice(null, "Wood", false)).toEqual({ wantStl: false, wantParasolid: false });
    expect(initialFileChoice(null, "Polycarbonate", true)).toEqual({ wantStl: false, wantParasolid: false });
  });
});

describe("hasNoRevision", () => {
  it("is true for Standard Content, marked standard and vendor parts, like the server", () => {
    expect(hasNoRevision({ isStandardContent: true })).toBe(true);
    expect(hasNoRevision({ markedStandard: true })).toBe(true);
    expect(hasNoRevision({ vendor: "McMaster" })).toBe(true);
    expect(hasNoRevision({ vendor: "  " })).toBe(false);
    expect(hasNoRevision({ vendor: "" })).toBe(false);
  });
});

describe("revisionLabel", () => {
  it("shows the server's number, none for standard parts, new for unsaved ones", () => {
    expect(revisionLabel({ revision: 3 }, false)).toBe("3");
    expect(revisionLabel({ revision: 3 }, true)).toBe("—");
    expect(revisionLabel(null, false)).toBe("new");
    expect(revisionLabel(null, true)).toBe("—");
  });

  it("counts a saved part without a number as 1, and shows an old text value as it is", () => {
    expect(revisionLabel({}, false)).toBe("1");
    expect(revisionLabel({ revision: "" }, false)).toBe("1");
    expect(revisionLabel({ revision: "B" }, false)).toBe("B");
  });
});

describe("revisionChange", () => {
  const saved = (fields: Parameters<typeof testRow>[0]) =>
    testRow({ source: "db", revision: "3", modified: ["material"], baseline: {}, saved: { geometryHash: "old" }, ...fields });

  it("says the next number only when the part's shape changed", () => {
    expect(revisionChange(saved({}), "new")).toEqual({ from: "3", to: "4 (shape changed)" });
    expect(revisionChange(saved({ revision: "B" }), "new")).toEqual({ from: "B", to: "next (shape changed)" });
    // Even without edits in the table.
    expect(revisionChange(saved({ modified: [] }), "new")).toEqual({ from: "3", to: "4 (shape changed)" });
  });

  it("says nothing for edits without a shape change (material, name...)", () => {
    expect(revisionChange(saved({}))).toBeNull();
    expect(revisionChange(saved({}), "old")).toBeNull();
    // No saved fingerprint yet: the server doesn't bump.
    expect(revisionChange(saved({ saved: {} }), "new")).toBeNull();
  });

  it("says nothing for unsaved, standard parts and assemblies", () => {
    expect(revisionChange(saved({ source: "onshape-only" }), "new")).toBeNull();
    expect(revisionChange(saved({ markedStandard: true }), "new")).toBeNull();
    expect(revisionChange(saved({ vendor: "McMaster" }), "new")).toBeNull();
    expect(revisionChange(saved({ isAssembly: true }), "new")).toBeNull();
    expect(revisionChange(saved({ isStandardContent: true }), "new")).toBeNull();
  });

  it("says a part unmarked as standard starts again at 1", () => {
    // The baseline keeps the standard mark as a boolean (typed as text / numbers).
    const baseline = { markedStandard: true } as unknown as Record<string, string | number>;
    expect(revisionChange(saved({ revision: "—", modified: ["markedStandard"], baseline }))).toEqual({
      from: "—",
      to: "1",
    });
  });
});

describe("needsCatalogNumber (Publish waits for these)", () => {
  it("is every made item, part or assembly, without a catalog number", () => {
    expect(needsCatalogNumber(testRow({ catalogNumber: "" }))).toBe(true);
    expect(needsCatalogNumber(testRow({ catalogNumber: "   " }))).toBe(true);
    expect(needsCatalogNumber(testRow({ isAssembly: true, catalogNumber: "" }))).toBe(true);
    expect(needsCatalogNumber(testRow({ catalogNumber: "2714-1003" }))).toBe(false);
  });

  it("skips bought items: Standard Content, vendor parts, items marked standard", () => {
    expect(needsCatalogNumber(testRow({ catalogNumber: "", isStandardContent: true }))).toBe(false);
    expect(needsCatalogNumber(testRow({ catalogNumber: "", vendor: "McMaster" }))).toBe(false);
    expect(needsCatalogNumber(testRow({ catalogNumber: "", markedStandard: true }))).toBe(false);
  });
});
