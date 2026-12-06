import { describe, expect, it } from "vitest";
import { applyTableEdit } from "../../../../../extension/panel/bom/rows/tableEdit";
import { withChangeTracking } from "../../../../../extension/panel/bom/rows/rowRules";
import { testRow } from "./testRows";

const loaded = (fields: Parameters<typeof testRow>[0]) => withChangeTracking(testRow(fields), null);

describe("applyTableEdit (a table edit applied to the rows)", () => {
  it("marks an edited cell and counts it as an undoable edit", () => {
    const rows = [loaded({ id: "p", name: "Plate", source: "db" })];
    const { nextRows, edited, blocked } = applyTableEdit(rows, [{ ...rows[0], name: "Plate v2" }], false);
    expect(nextRows[0].name).toBe("Plate v2");
    expect(nextRows[0].modified).toContain("name");
    expect([edited, blocked]).toEqual([true, false]);
  });

  it("while locked (refresh / publish / loading) puts the cell back", () => {
    const rows = [loaded({ id: "p", name: "Plate", source: "db" })];
    const { nextRows, edited, blocked } = applyTableEdit(rows, [{ ...rows[0], name: "Plate v2" }], true);
    expect(nextRows[0].name).toBe("Plate");
    expect([edited, blocked]).toEqual([false, true]);
  });

  it("expanding a row is not an edit", () => {
    const rows = [loaded({ id: "a", isAssembly: true, isExpanded: false })];
    const { edited } = applyTableEdit(rows, [{ ...rows[0], isExpanded: true }], false);
    expect(edited).toBe(false);
  });

  it("a sub-assembly marked standard keeps its insides, locked; unmarked, it says so (a tree saved without them loads them)", () => {
    const asm = loaded({ id: "a", isAssembly: true, source: "db" });
    const child = loaded({ id: "c", parentId: "a", isAssembly: true, source: "db" });
    const grandchild = loaded({ id: "g", parentId: "c", name: "Slice", source: "db" });
    const marked = applyTableEdit([asm, child, grandchild], [{ ...asm, markedStandard: true }, child, grandchild], false);
    expect(marked.nextRows.map((r) => r.id)).toEqual(["a", "c", "g"]);
    // Its insides can't be edited now (from the table or any other way), and the table's flag isn't kept.
    const [a, c, g] = marked.nextRows;
    const edit = applyTableEdit(marked.nextRows, [a, c, { ...g, name: "Other", insideBought: true }], false);
    expect(edit.nextRows[2].name).toBe("Slice");
    expect(edit.nextRows[2]).not.toHaveProperty("insideBought");
    expect(applyTableEdit(marked.nextRows, [a, c, { ...g, name: "Other" }], false).blocked).toBe(true);
    const unmarked = applyTableEdit([a, c, g], [{ ...a, markedStandard: false }, c, g], false);
    expect(unmarked.unmarkedNow.map((r) => r.id)).toEqual(["a"]);
    // Unmarked: editable again.
    expect(applyTableEdit(unmarked.nextRows, [unmarked.nextRows[0], c, { ...g, name: "Other" }], false).nextRows[2].name).toBe("Other");
  });
});
