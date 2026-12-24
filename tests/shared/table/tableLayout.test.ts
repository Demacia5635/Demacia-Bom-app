import { describe, expect, it } from "vitest";
import { CELL_PADDING, fitColumnWidths, isResizableColumn, minColumnWidth, userWidthOf, narrowFrozenWidths, TREE_INDENT, treeColumnIndexOf, treeColumnMinWidth } from "../../../shared/table/tableLayout";

describe("the avatar is always fully visible (2026-12-05)", () => {
  it("the tree (indent, expand toggle) goes in the first column that isn't a picture", () => {
    expect(treeColumnIndexOf([{ type: "image" }, { type: "string" }, { type: "string" }])).toBe(1);
    expect(treeColumnIndexOf([{ type: "string" }, { type: "image" }])).toBe(0);
    expect(treeColumnIndexOf([{ type: "image" }])).toBe(0);
  });

  it("a narrow table never caps a frozen picture column below its width", () => {
    // A 200 px side panel: 100 px for the frozen columns.
    const widths = narrowFrozenWidths(
      [
        { key: "avatar", width: 56, image: true },
        { key: "name", width: 200 },
      ],
      200
    );
    expect(widths.get("avatar")).toBe(56);
    expect(widths.get("name")).toBe(48);
    // Even with almost no room.
    expect(narrowFrozenWidths([{ key: "avatar", width: 56, image: true }], 40).get("avatar")).toBe(56);
    // An avatar column without a set width (the website's, 120 by default) shrinks to fit its picture.
    expect(narrowFrozenWidths([{ key: "avatar", width: 120, image: true }], 390).get("avatar")).toBe(56);
  });

  it("other frozen columns share half the width as before", () => {
    const widths = narrowFrozenWidths(
      [
        { key: "a", width: 120 },
        { key: "b", width: 300 },
      ],
      400
    );
    expect(widths.get("a")).toBe(100);
    expect(widths.get("b")).toBe(100);
  });
});

describe("deep tree rows keep their name", () => {
  it("the tree column is wide enough for the deepest row's indent, arrow and 100 px of name", () => {
    expect(TREE_INDENT).toBe(16);
    expect(treeColumnMinWidth(0)).toBe(132);
    expect(treeColumnMinWidth(5)).toBe(5 * 16 + 32 + 100);
  });

  it("with 10 characters measured, the name keeps those (plus the cell's right padding)", () => {
    expect(treeColumnMinWidth(2, 80 + CELL_PADDING / 2)).toBe(2 * 16 + 32 + 92);
  });

  it("a narrow table doesn't cap the tree column below that", () => {
    const widths = narrowFrozenWidths(
      [
        { key: "avatar", width: 56, image: true },
        { key: "name", width: 212, min: treeColumnMinWidth(5) },
      ],
      360
    );
    expect(widths.get("name")).toBe(212);
  });
});

describe("any column narrows to 10 characters (the user's rule, 2026-12-24)", () => {
  it("is 10 characters of text and the cell's padding, whatever is in the column", () => {
    expect(minColumnWidth(78.4)).toBe(Math.ceil(78.4 + CELL_PADDING));
    expect(minColumnWidth(78.4, "number")).toBe(103);
  });

  it("falls back to about 10 characters when the font can't be measured", () => {
    expect(minColumnWidth(0)).toBe(80 + CELL_PADDING);
  });

  it("columns without text never get wider for it: picture, checkbox, button", () => {
    expect(minColumnWidth(78.4, "image")).toBe(56);
    expect(minColumnWidth(78.4, "boolean")).toBe(48);
    expect(minColumnWidth(78.4, "button")).toBe(60);
  });
});

describe("fitColumnWidths: the widths shown", () => {
  it("keeps a narrowed column narrow: nothing handed back to it", () => {
    expect(fitColumnWidths([300, 104, 300], [104, 104, 104], 600)).toEqual([300, 104, 300]);
  });

  it("raises a width saved before the minimum existed (old saves still load)", () => {
    expect(fitColumnWidths([60, 200], [104, 104], 0)).toEqual([104, 200]);
  });

  it("the last column fills the room left, so the table fills its box", () => {
    expect(fitColumnWidths([104, 104, 120], [104, 104, 104], 500)).toEqual([104, 104, 292]);
  });

  it("no columns: nothing to fit", () => {
    expect(fitColumnWidths([], [], 500)).toEqual([]);
  });
});

describe("the picture column isn't resizable (the user, 2026-12-24)", () => {
  it("has no resize handle; every other column has one", () => {
    expect(isResizableColumn({ type: "image" })).toBe(false);
    for (const type of ["string", "number", "select", "boolean", "button", undefined]) expect(isResizableColumn({ type })).toBe(true);
  });

  it("ignores a width saved for it before, so it keeps its default width", () => {
    const saved = { avatar: 300, name: 90 };
    expect(userWidthOf({ key: "avatar", type: "image" }, saved)).toBeUndefined();
    expect(userWidthOf({ key: "name", type: "string" }, saved)).toBe(90);
    expect(userWidthOf({ key: "mass", type: "number" }, saved)).toBeUndefined();
  });
});
