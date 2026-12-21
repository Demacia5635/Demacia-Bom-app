import { describe, expect, it } from "vitest";
import {
  catalogNumberInName,
  countMissingCatalogNumbers,
  fileRuleForMaterial,
  fillCatalogNumberAfterEdit,
  fillCatalogNumberFromName,
  FILLED_FROM_NAME_NOTE,
  isFilledFromName,
  hasNoRevision,
  initialFileChoice,
  materialEditedParts,
  needsCatalogNumber,
  revisionChange,
  retrackRow,
  revisionLabel,
  takeSavedEngineer,
  withChangeTracking,
} from "../../../../../extension/panel/bom/rows/rowRules";
import { findSameNumberGroups } from "../../../../../extension/panel/bom/rows/sameParts";
import { mergeEdits } from "../../../../../extension/panel/bom/rows/mergeEdits";
import buildAssemblyBomColumns from "../../../../../extension/panel/bom/components/table/assemblyBomColumns";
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
  it("is true for bought parts (Standard Content, Part type Standard or Purchased), like the server", () => {
    expect(hasNoRevision({ isStandardContent: true })).toBe(true);
    expect(hasNoRevision({ partType: "standard" })).toBe(true);
    expect(hasNoRevision({ partType: "purchased" })).toBe(true);
    expect(hasNoRevision({ partType: "regular" })).toBe(false);
    expect(hasNoRevision({})).toBe(false);
    // A vendor alone no longer makes a part bought (#44).
    expect(hasNoRevision(testRow({ vendor: "McMaster" }))).toBe(false);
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
    expect(revisionChange(saved({ partType: "purchased" }), "new")).toBeNull();
    expect(revisionChange(saved({ partType: "standard" }), "new")).toBeNull();
    expect(revisionChange(saved({ isAssembly: true }), "new")).toBeNull();
    expect(revisionChange(saved({ isStandardContent: true }), "new")).toBeNull();
  });

  it("says a part made again (bought before, Regular now) starts again at 1", () => {
    const baseline = { partType: "purchased" };
    expect(revisionChange(saved({ revision: "—", partType: "regular", modified: ["partType"], baseline }))).toEqual({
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

  it("skips bought items: Standard Content, Part type Standard or Purchased, and a bought kit's insides", () => {
    expect(needsCatalogNumber(testRow({ catalogNumber: "", isStandardContent: true }))).toBe(false);
    expect(needsCatalogNumber(testRow({ catalogNumber: "", partType: "purchased" }))).toBe(false);
    expect(needsCatalogNumber(testRow({ catalogNumber: "", partType: "standard" }))).toBe(false);
    expect(needsCatalogNumber(testRow({ catalogNumber: "", insideBought: true }))).toBe(false);
  });

  it("a vendor part left Regular still needs one (#44: a vendor alone isn't bought)", () => {
    expect(needsCatalogNumber(testRow({ catalogNumber: "", vendor: "McMaster" }))).toBe(true);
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
    const marked = { ...part, partType: "purchased" as const };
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

describe("\"Filled from the name\" tooltip on the Catalog No. cell (2026-12-05)", () => {
  /** 2714-1208: a new part named by its number, empty Part number in Onshape. */
  const loadedRow = () => fillCatalogNumberFromName(withChangeTracking(testRow({ id: "p8", name: "2714-1208", catalogNumber: "" }), null));
  const tooltip = (row: ReturnType<typeof loadedRow>) =>
    buildAssemblyBomColumns().find((c) => c.key === "catalogNumber")!.cellTitle!(row);

  it("shows on a filled number, which stays a marked change", () => {
    const row = loadedRow();
    expect(row.catalogNumber).toBe("2714-1208");
    expect(row.modified).toContain("catalogNumber");
    expect(isFilledFromName(row)).toBe(true);
    expect(tooltip(row)).toBe(FILLED_FROM_NAME_NOTE);
    expect(FILLED_FROM_NAME_NOTE).toBe("Filled from the name; saved when you publish.");
  });

  it("not when the user typed the number, and gone once they edit the cell", () => {
    const typed = withChangeTracking(testRow({ id: "t", name: "Bracket", catalogNumber: "" }), null);
    const edited = fillCatalogNumberAfterEdit(typed, { ...typed, catalogNumber: "2714-1300", modified: ["catalogNumber"] });
    expect(tooltip(edited)).toBeUndefined();
    const row = loadedRow();
    const changed = fillCatalogNumberAfterEdit(row, { ...row, catalogNumber: "2714-1299", modified: ["catalogNumber"] });
    expect(changed.catalogNumberFromName).toBeUndefined();
    expect(tooltip(changed)).toBeUndefined();
    // Typing the same number back is the user's own value now.
    const back = fillCatalogNumberAfterEdit(changed, { ...changed, catalogNumber: "2714-1208", modified: ["catalogNumber"] });
    expect(tooltip(back)).toBeUndefined();
  });

  it("survives the saved copy and a refresh that keeps edits", () => {
    const saved = JSON.parse(JSON.stringify(loadedRow()));
    expect(tooltip(saved)).toBe(FILLED_FROM_NAME_NOTE);
    // Renamed in the panel (the fill came from that edit): the fresh row has Onshape's old name.
    const base = withChangeTracking(testRow({ id: "r", name: "Plate", catalogNumber: "" }), null);
    const renamed = fillCatalogNumberAfterEdit(base, { ...base, name: "2714-1209 Plate" });
    expect(tooltip(renamed)).toBe(FILLED_FROM_NAME_NOTE);
    const { rows } = mergeEdits([renamed], [withChangeTracking(testRow({ id: "r", name: "Plate", catalogNumber: "" }), null)]);
    expect(rows[0].catalogNumber).toBe("2714-1209");
    expect(tooltip(rows[0])).toBe(FILLED_FROM_NAME_NOTE);
  });

  it("gone once published (no longer a change)", () => {
    const row = loadedRow();
    const published = { ...row, baseline: { ...row.baseline, catalogNumber: "2714-1208" }, modified: [] };
    expect(tooltip(published)).toBeUndefined();
  });
});

describe("takeSavedEngineer (saved copies from before the engineer fix, 2026-12-05)", () => {
  /** A row as the old build saved it: Onshape's engineer, the database's in baseline. */
  const oldRow = (onshape: string, db: string, fields = {}) =>
    withChangeTracking(testRow({ id: "a", source: "db", engineer: onshape, ...fields }), { engineer: db } as never);

  it("takes the database's engineer where it wasn't the user's edit", () => {
    const row = oldRow("", "Eyal Edward Bar");
    expect(row.modified).toContain("engineer");
    const fixed = takeSavedEngineer(row);
    expect(fixed.engineer).toBe("Eyal Edward Bar");
    expect(fixed.modified).not.toContain("engineer");
  });

  it("keeps a real edit to another name, bought items, and rows without a saved engineer", () => {
    const edited = retrackRow({ ...oldRow("", "Eyal Edward Bar"), engineer: "Dana" });
    expect(takeSavedEngineer(edited).engineer).toBe("Dana");
    const bought = oldRow("", "Eyal Edward Bar", { isStandardContent: true });
    expect(takeSavedEngineer(bought)).toBe(bought);
    const none = oldRow("Someone", "");
    expect(takeSavedEngineer(none)).toBe(none);
  });

  it("leaves the user's other edits on the row", () => {
    const row = retrackRow({ ...oldRow("", "Eyal Edward Bar"), comments: "check" });
    const fixed = takeSavedEngineer(row);
    expect(fixed.comments).toBe("check");
    expect(fixed.modified).toEqual(["comments"]);
  });
});
