import { describe, expect, it } from "vitest";
import { editedCatalogNumbers, hasEdits, mergeEdits, publishConflicts, takeOnshape } from "../../../../../extension/panel/bom/rows/mergeEdits";
import { retrackRow, withChangeTracking } from "../../../../../extension/panel/bom/rows/rowRules";
import { testRow } from "./testRows";
import type AssemblyBomRow from "../../../../../extension/panel/bom/models/assemblyBomRow";

/** A row as loaded (Onshape values, no saved record), then edited. */
const loaded = (id: string, fields: Partial<AssemblyBomRow> = {}) => withChangeTracking(testRow({ id, name: id, ...fields }), null);
const edit = (row: AssemblyBomRow, fields: Partial<AssemblyBomRow>) => retrackRow({ ...row, ...fields });

describe("mergeEdits (Refresh BOM keeps the user's edits)", () => {
  it("puts each edit back on the fresh row with the same ID, which stays modified", () => {
    const before = [edit(loaded("a", { material: "" }), { material: "Aluminum 6061" }), loaded("b")];
    const fresh = [loaded("a", { material: "" }), loaded("b", { description: "new from Onshape" })];
    const { rows, kept, conflicts } = mergeEdits(before, fresh);
    expect(kept).toBe(1);
    expect(conflicts).toEqual([]);
    expect(rows[0].material).toBe("Aluminum 6061");
    expect(rows[0].modified).toContain("material");
    // Untouched rows are the fresh ones, as they are.
    expect(rows[1]).toBe(fresh[1]);
  });

  it("keeps the user's value when Onshape changed the same cell, and lists it", () => {
    const before = [edit(loaded("a", { name: "Plate" }), { name: "Plate v2" })];
    const fresh = [loaded("a", { name: "Plate (Onshape)" })];
    const { rows, conflicts } = mergeEdits(before, fresh);
    expect(rows[0].name).toBe("Plate v2");
    expect(conflicts).toEqual([{ rowId: "a", item: "Plate v2", field: "name", kind: "changed", mine: "Plate v2", onshape: "Plate (Onshape)" }]);
    // "Take Onshape's" puts the new Onshape value back, no longer an edit.
    const taken = takeOnshape(rows, conflicts[0]);
    expect(taken[0].name).toBe("Plate (Onshape)");
    expect(taken[0].modified).not.toContain("name");
  });

  it("the final row (renamed in the panel, number cleared) gets the load's fill (R2)", () => {
    const part = loaded("p9", { name: "Part 9", catalogNumber: "9901-0001" });
    const before = [edit(part, { name: "9901-0006 beer", catalogNumber: "" })];
    const { rows } = mergeEdits(before, [loaded("p9", { name: "Part 9", catalogNumber: "9901-0001" })]);
    expect(rows[0].name).toBe("9901-0006 beer");
    expect(rows[0].catalogNumber).toBe("9901-0006");
    expect(rows[0].modified).toEqual(expect.arrayContaining(["name", "catalogNumber"]));
    // A kept number is never overwritten.
    const kept = mergeEdits([edit(part, { name: "9901-0006 beer" })], [loaded("p9", { name: "Part 9", catalogNumber: "9901-0001" })]);
    expect(kept.rows[0].catalogNumber).toBe("9901-0001");
  });

  it("Take Onshape's name fills an empty number like a rename", () => {
    const before = [edit(loaded("a", { name: "Plate", catalogNumber: "" }), { name: "Plate v2" })];
    const { rows, conflicts } = mergeEdits(before, [loaded("a", { name: "9901-0008 Plate", catalogNumber: "" })]);
    expect(rows[0].catalogNumber).toBe("");
    const taken = takeOnshape(rows, conflicts[0]);
    expect(taken[0].name).toBe("9901-0008 Plate");
    expect(taken[0].catalogNumber).toBe("9901-0008");
  });

  it("an engineer edit is kept but never listed as \"Onshape changed it\"", () => {
    const before = [edit(loaded("a", { engineer: "Dana" }), { engineer: "Noa" })];
    const { rows, conflicts } = mergeEdits(before, [loaded("a", { engineer: "Avi" })]);
    expect(rows[0].engineer).toBe("Noa");
    expect(conflicts).toEqual([]);
  });

  it("lists edits of items no longer in the assembly", () => {
    const before = [edit(loaded("gone"), { comments: "check this" })];
    const { rows, conflicts } = mergeEdits(before, [loaded("other")]);
    expect(rows.map((r) => r.id)).toEqual(["other"]);
    expect(conflicts).toEqual([{ rowId: "gone", item: "gone", field: "comments", kind: "gone", mine: "check this" }]);
  });

  it("drops an edit Onshape now has anyway (no conflict, nothing to keep)", () => {
    const before = [edit(loaded("a", { description: "" }), { description: "Bracket" })];
    const { rows, kept, conflicts } = mergeEdits(before, [loaded("a", { description: "Bracket" })]);
    expect(kept).toBe(0);
    expect(conflicts).toEqual([]);
    expect(rows[0].modified).not.toContain("description");
  });

  it("puts an edit back on every use of a shared sub-assembly", () => {
    const before = [edit(loaded("s", { isAssembly: true, parentId: "A" }), { comments: "x" })];
    const fresh = [loaded("s", { isAssembly: true, parentId: "A" }), loaded("s", { isAssembly: true, parentId: "B" })];
    const { rows } = mergeEdits(before, fresh);
    expect(rows.map((r) => r.comments)).toEqual(["x", "x"]);
  });

  it("knows whether there are edits to keep", () => {
    expect(hasEdits([loaded("a")])).toBe(false);
    expect(hasEdits([edit(loaded("a"), { price: 3 })])).toBe(true);
  });
});

describe("publishConflicts (Publish asks about name and material vs Onshape)", () => {
  it("asks when the panel's name differs from Onshape's, even if Onshape didn't change (the user's case)", () => {
    const row = edit(loaded("p", { name: "part testKAKFNAKSA", onshape: { name: "Part 7" } }), { name: "part BEERSASA" });
    expect(publishConflicts([row])).toEqual([
      { rowId: "p", item: "part BEERSASA", field: "name", kind: "changed", mine: "part BEERSASA", onshape: "Part 7" },
    ]);
    // "Take Onshape's" publishes Onshape's name.
    expect(takeOnshape([row], publishConflicts([row])[0])[0].name).toBe("Part 7");
  });

  it("ignores case and extra spaces", () => {
    expect(publishConflicts([loaded("p", { name: "  part  7 ", onshape: { name: "Part 7" } })])).toEqual([]);
  });

  it("asks about a material Onshape doesn't have yet, and about a different one", () => {
    const empty = loaded("a", { material: "Aluminum 6061", onshape: { name: "a", material: "" } });
    const other = loaded("b", { material: "Polycarbonate", onshape: { name: "b", material: "Aluminum 6061" } });
    expect(publishConflicts([empty, other]).map((c) => [c.rowId, c.field, c.onshape])).toEqual([
      ["a", "material", ""],
      ["b", "material", "Aluminum 6061"],
    ]);
  });

  it("asks about nothing else, nor about values Onshape didn't give (no Material column)", () => {
    const row = edit(loaded("p", { onshape: { name: "p" } }), { description: "new", comments: "x", price: 3, material: "Steel" });
    expect(publishConflicts([row])).toEqual([]);
  });

  it("skips locked items, an assembly's material, and repeats of a shared sub-assembly", () => {
    const vendor = loaded("v", { name: "Bearing", vendor: "McMaster", onshape: { name: "Bearing 6x10" } });
    const asm = loaded("s", { isAssembly: true, name: "Arm", material: "x", onshape: { name: "Arm v2", material: "y" } });
    const again = { ...asm, parentId: "other" };
    expect(publishConflicts([vendor, asm, again]).map((c) => [c.rowId, c.field])).toEqual([["s", "name"]]);
  });
});

describe("editedCatalogNumbers (a refresh looks parts up by them, 2026-12-05)", () => {
  it("lists parts whose catalog number was edited here, not assemblies or untouched rows", () => {
    const edited = retrackRow({ ...loaded("p1", { catalogNumber: "" }), catalogNumber: " 2714-0005 " });
    const untouched = loaded("p2", { catalogNumber: "2714-0006" });
    const asm = retrackRow({ ...loaded("a1", { isAssembly: true, catalogNumber: "" }), catalogNumber: "2714-0000" });
    const renamed = retrackRow({ ...loaded("p3", { catalogNumber: "2714-0007" }), name: "Other" });
    expect([...editedCatalogNumbers([edited, untouched, asm, renamed])]).toEqual([["p1", "2714-0005"]]);
  });
});
