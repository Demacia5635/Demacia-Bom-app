import { describe, expect, it } from "vitest";
import { emptyHistory, record, redo, undo } from "../../../../shared/table/grid/editHistory";

const step = (v: string, before: string) => ({ before: [{ rowId: "r1", key: "name", value: before }], after: [{ rowId: "r1", key: "name", value: v }] });

describe("edit history (table undo / redo)", () => {
  it("undoes the last step by writing back its before values, then redoes it", () => {
    let h = record(record(emptyHistory(), step("B", "A")), step("C", "B"));
    const u = undo(h)!;
    expect(u.apply).toEqual([{ rowId: "r1", key: "name", value: "B" }]);
    h = u.history;
    const r = redo(h)!;
    expect(r.apply).toEqual([{ rowId: "r1", key: "name", value: "C" }]);
  });

  it("drops what was undone once a new edit is made", () => {
    let h = record(emptyHistory(), step("B", "A"));
    h = undo(h)!.history;
    h = record(h, step("X", "A"));
    expect(redo(h)).toBeNull();
    expect(h.past).toHaveLength(1);
  });

  it("ignores empty steps and has nothing to undo at the start", () => {
    expect(undo(emptyHistory())).toBeNull();
    expect(record(emptyHistory(), { before: [], after: [] }).past).toHaveLength(0);
  });

  it("keeps at most 100 steps", () => {
    let h = emptyHistory();
    for (let i = 0; i < 130; i++) h = record(h, step(String(i), String(i - 1)));
    expect(h.past).toHaveLength(100);
  });
});
