import { describe, expect, it } from "vitest";
import { hasEdits, mergeEdits, takeOnshape } from "./mergeEdits";
import { retrackRow, withChangeTracking } from "./rowRules";
import { testRow } from "./testRows";
import type AssemblyBomRow from "./AssemblyBomRow";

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
