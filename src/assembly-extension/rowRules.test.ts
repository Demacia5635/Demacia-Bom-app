import { describe, expect, it } from "vitest";
import {
  catalogNumberInName,
  countMissingCatalogNumbers,
  fileRuleForMaterial,
  fillCatalogNumberAfterEdit,
  fillCatalogNumberFromName,
  hasNoRevision,
  initialFileChoice,
  materialEditedParts,
  needsCatalogNumber,
  revisionChange,
  revisionLabel,
  withChangeTracking,
} from "./rowRules";
import { findSameNumberGroups } from "./sameParts";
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

describe("countMissingCatalogNumbers (what Publish waits for)", () => {
  it("never counts an item that has a catalog number, however it's stored", () => {
    const rows = [
      testRow({ id: "a", name: "part 9", catalogNumber: "9901-0004" }),
      testRow({ id: "b", catalogNumber: " 9901-0005 " }),
      testRow({ id: "c", catalogNumber: 99010006 as unknown as string }),
      testRow({ id: "d", isAssembly: true, catalogNumber: "9901-1000" }),
    ];
    expect(countMissingCatalogNumbers(rows)).toBe(0);
  });

  it("counts each made item once, wherever it's used, and no bought ones", () => {
    const rows = [
      testRow({ id: "p", catalogNumber: "" }),
      testRow({ id: "p", parentId: "s", catalogNumber: "" }), // the same part elsewhere
      testRow({ id: "s", isAssembly: true, catalogNumber: "" }),
      testRow({ id: "bolt", catalogNumber: "", isStandardContent: true }),
      testRow({ id: "ok", catalogNumber: "9901-0001" }),
    ];
    expect(countMissingCatalogNumbers(rows)).toBe(2);
  });
});

describe("catalogNumberInName: a number at the start of the name (the user's rule)", () => {
  it("takes the whole name, or a number followed by a space, -, _ or (", () => {
    expect(catalogNumberInName("9901-0000")).toBe("9901-0000");
    expect(catalogNumberInName("  9901-0000  ")).toBe("9901-0000");
    expect(catalogNumberInName("9901-0000 Drivetrain")).toBe("9901-0000");
    expect(catalogNumberInName("9901-0000 - Drivetrain")).toBe("9901-0000");
    expect(catalogNumberInName("9901-0000-Drivetrain")).toBe("9901-0000");
    expect(catalogNumberInName("9901-0000_v2")).toBe("9901-0000");
    expect(catalogNumberInName("9901-0000(old)")).toBe("9901-0000");
  });

  it("ignores numbers inside a name, with letters stuck to them, or malformed", () => {
    expect(catalogNumberInName("Spacer for 2714-1003")).toBeNull();
    expect(catalogNumberInName("2714-1003A")).toBeNull();
    expect(catalogNumberInName("2714-10034")).toBeNull();
    expect(catalogNumberInName("271-1003 plate")).toBeNull();
    expect(catalogNumberInName("part 9")).toBeNull();
  });
});

describe("fillCatalogNumberFromName", () => {
  it("fills an empty number as a marked edit, from a number at the start of the name", () => {
    const loaded = testRow({ name: "9901-0003 Bracket", catalogNumber: "" });
    const row = { ...loaded, loaded: { ...loaded } } as unknown as typeof loaded;
    const filled = fillCatalogNumberFromName(row);
    expect(filled.catalogNumber).toBe("9901-0003");
    expect(filled.modified).toContain("catalogNumber");
  });

  it("never overwrites a number, and leaves bought items alone", () => {
    const has = testRow({ name: "9901-0003 Bracket", catalogNumber: "9901-0007" });
    expect(fillCatalogNumberFromName(has).catalogNumber).toBe("9901-0007");
    const bolt = testRow({ name: "9901-0003 Bolt", catalogNumber: "", isStandardContent: true });
    expect(fillCatalogNumberFromName(bolt).catalogNumber).toBe("");
  });

  it("a filled number equal to another item's is still caught by Publish's same-number check (no silent merge)", () => {
    const other = testRow({ id: "x", name: "Plate", catalogNumber: "9901-0003" });
    const named = fillCatalogNumberFromName(testRow({ id: "y", name: "9901-0003 Bracket", catalogNumber: "" }));
    const groups = findSameNumberGroups([other, named]);
    expect(groups).toHaveLength(1);
    expect(groups[0].items.map((i) => i.id).sort()).toEqual(["x", "y"]);
  });
});

describe("fillCatalogNumberAfterEdit (a name or number edit in the panel)", () => {
  const part = withChangeTracking(testRow({ id: "p9", name: "Part 9", catalogNumber: "" }), null);

  it("a new name that starts with a number fills an empty one, in the same edit", () => {
    const renamed = fillCatalogNumberAfterEdit(part, { ...part, name: "9901-0006 beer" });
    expect(renamed.catalogNumber).toBe("9901-0006");
    expect(renamed.modified).toEqual(expect.arrayContaining(["name", "catalogNumber"]));
  });

  it("never overwrites a number, and leaves bought items alone", () => {
    const numbered = { ...part, catalogNumber: "9901-0007" };
    expect(fillCatalogNumberAfterEdit(numbered, { ...numbered, name: "9901-0006 beer" }).catalogNumber).toBe("9901-0007");
    const bought = { ...part, isStandardContent: true };
    expect(fillCatalogNumberAfterEdit(bought, { ...bought, name: "9901-0006 beer" }).catalogNumber).toBe("");
    const marked = { ...part, markedStandard: true };
    expect(fillCatalogNumberAfterEdit(marked, { ...marked, name: "9901-0006 beer" }).catalogNumber).toBe("");
  });

  it("emptying the number of a numbered name fills it again; another number is kept", () => {
    const named = { ...part, name: "9901-0006 beer", catalogNumber: "9901-0004" };
    expect(fillCatalogNumberAfterEdit(named, { ...named, catalogNumber: "" }).catalogNumber).toBe("9901-0006");
    expect(fillCatalogNumberAfterEdit(named, { ...named, catalogNumber: "9901-0009" }).catalogNumber).toBe("9901-0009");
    // Other edits leave the row as it is.
    const other = { ...part, catalogNumber: "" };
    expect(fillCatalogNumberAfterEdit(other, { ...other, comments: "x" }).catalogNumber).toBe("");
  });
});
