import { describe, expect, it } from "vitest";
import { applyTableEdit } from "../../../../../extension/panel/bom/rows/tableEdit";
import { markMirroredBought, mirrorPartnerNames, mirrorPartners } from "../../../../../extension/panel/bom/rows/mirrorCopies";
import { withChangeTracking } from "../../../../../extension/panel/bom/rows/rowRules";
import { testRow } from "./testRows";
import type AssemblyBomRow from "../../../../../extension/panel/bom/models/assemblyBomRow";

const loaded = (fields: Partial<AssemblyBomRow>) => withChangeTracking(testRow(fields), null);
const edit = (rows: AssemblyBomRow[], id: string, fields: Partial<AssemblyBomRow>, locked = false) =>
  applyTableEdit(rows, rows.map((r) => (r.id === id ? { ...r, ...fields } : r)), locked);
const typeOf = (rows: AssemblyBomRow[], id: string) => rows.find((r) => r.id === id)?.partType;

/** A bought gearbox, its mirrored copy (marked Standard on load), and an unrelated part. */
const tree = () =>
  markMirroredBought([
    loaded({ id: "orig", name: "MAXPlanetary (REV)", partType: "purchased", partTypeSaved: "purchased", vendor: "REV" }),
    loaded({ id: "copy", name: "MAXPlanetary (REV)-Mirrored" }),
    loaded({ id: "other", name: "Plate" }),
  ]);

describe("a mirrored copy and its original share their Part type (the user's rule, 2026-12-22)", () => {
  it("pairs by name with the Mirrored marker, both ways; a plain same name isn't linked", () => {
    const rows = tree();
    expect(mirrorPartners(rows, rows[1]).map((r) => r.id)).toEqual(["orig"]);
    expect(mirrorPartners(rows, rows[0]).map((r) => r.id)).toEqual(["copy"]);
    expect(mirrorPartners(rows, rows[2])).toEqual([]);
    expect(mirrorPartners([loaded({ id: "a", name: "Part 1" }), loaded({ id: "b", name: "Part 1" })], loaded({ id: "a", name: "Part 1" }))).toEqual([]);
  });

  it("unticking the copy (back to Regular) changes the original too, in one edit, both marked as changes", () => {
    const rows = tree();
    expect(typeOf(rows, "copy")).toBe("standard");
    const { nextRows, edited } = edit(rows, "copy", { partType: "regular" });
    expect(edited).toBe(true);
    expect(typeOf(nextRows, "copy")).toBe("regular");
    expect(typeOf(nextRows, "orig")).toBe("regular");
    expect(nextRows.find((r) => r.id === "orig")?.modified).toContain("partType");
    expect(typeOf(nextRows, "other")).toBeUndefined();
  });

  it("changing the original changes the copy, and the copy is no longer the load's automatic mark", () => {
    const { nextRows } = edit(tree(), "orig", { partType: "regular" });
    expect(typeOf(nextRows, "copy")).toBe("regular");
    expect(nextRows.find((r) => r.id === "copy")?.partTypeFromMirror).toBeUndefined();
  });

  it("a refused edit (mid-refresh) changes neither", () => {
    const rows = tree();
    const { nextRows } = edit(rows, "copy", { partType: "regular" }, true);
    expect(typeOf(nextRows, "copy")).toBe("standard");
    expect(typeOf(nextRows, "orig")).toBe("purchased");
  });

  it("Standard Content (its type can't be picked) is left as it is", () => {
    const rows = [loaded({ id: "sc", name: "Bolt", isStandardContent: true }), loaded({ id: "m", name: "Bolt-Mirrored", partType: "standard" })];
    const { nextRows } = edit(rows, "m", { partType: "regular" });
    expect(typeOf(nextRows, "m")).toBe("regular");
    expect(nextRows.find((r) => r.id === "sc")?.partType).toBeUndefined();
  });

  it("the original not in this tree: the copy changes alone", () => {
    const rows = [loaded({ id: "copy", name: "MAXPlanetary (REV)-Mirrored", partType: "standard" })];
    const { nextRows } = edit(rows, "copy", { partType: "regular" });
    expect(typeOf(nextRows, "copy")).toBe("regular");
    expect(nextRows).toHaveLength(1);
  });

  it("a saved choice is kept on the next load (no automatic mark over it)", () => {
    const reloaded = markMirroredBought([
      loaded({ id: "orig", name: "MAXPlanetary (REV)", partType: "regular", partTypeSaved: "regular" }),
      loaded({ id: "copy", name: "MAXPlanetary (REV)-Mirrored", partType: "regular", partTypeSaved: "regular" }),
    ]);
    expect(typeOf(reloaded, "copy")).toBe("regular");
    expect(reloaded.find((r) => r.id === "copy")?.modified ?? []).not.toContain("partType");
  });

  it("the hover note lists what else changes", () => {
    const names = mirrorPartnerNames(tree());
    expect(names.get("copy")).toEqual(["MAXPlanetary (REV)"]);
    expect(names.get("orig")).toEqual(["MAXPlanetary (REV)-Mirrored"]);
    expect(names.has("other")).toBe(false);
  });
});
