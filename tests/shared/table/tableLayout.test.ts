import { describe, expect, it } from "vitest";
import { narrowFrozenWidths, TREE_INDENT, treeColumnIndexOf, treeColumnMinWidth } from "../../../shared/table/tableLayout";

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
