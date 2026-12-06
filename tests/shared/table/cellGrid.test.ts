import { describe, expect, it } from "vitest";
import type { ColumnConfig, RowData } from "../../../shared/table/Table";
import { cellText, cellsOf, clearedText, fillSourceOf, fillTarget, formatClipboardGrid, inAnyRange, parseClipboardGrid, rangeOf, selectionStats, valueFromText } from "../../../shared/table/cellGrid";

type Row = RowData & { kind?: string };
const col = (c: Partial<ColumnConfig<Row>> & Pick<ColumnConfig<Row>, "type">): ColumnConfig<Row> =>
  ({ key: "k", label: "K", ...c }) as ColumnConfig<Row>;

describe("clipboard grid", () => {
  it("reads Excel's copy: rows by line, cells by tab, the last newline dropped", () => {
    expect(parseClipboardGrid("a\tb\r\nc\td\r\n")).toEqual([["a", "b"], ["c", "d"]]);
    expect(parseClipboardGrid("one")).toEqual([["one"]]);
  });

  it("writes tabs and newlines, flattening ones inside a cell", () => {
    expect(formatClipboardGrid([["a", "b\tc"], ["d", "e"]])).toBe("a\tb c\nd\te");
  });

  it("copies ticks as TRUE / FALSE and empty values as nothing", () => {
    expect(cellText(col({ type: "boolean" }), true)).toBe("TRUE");
    expect(cellText(col({ type: "string" }), undefined)).toBe("");
  });

  it("makes a range from any two corners", () => {
    expect(rangeOf({ row: 3, col: 1 }, { row: 1, col: 2 })).toEqual({ top: 1, bottom: 3, left: 1, right: 2 });
  });
});

describe("valueFromText", () => {
  it("accepts numbers the table accepts, and leaves the cell for anything else", () => {
    const price = col({ key: "price", type: "number" });
    expect(valueFromText(price, " 1.5 ")).toBe("1.5");
    expect(valueFromText(price, "1,5")).toBeUndefined();
    expect(valueFromText(price, "")).toBe("0");
    const qty = col({ key: "quantity", type: "number" });
    expect(valueFromText(qty, "3")).toBe("3");
    expect(valueFromText(qty, "3.2")).toBeUndefined();
  });

  it("reads ticks from TRUE/FALSE, yes/no, 1/0", () => {
    const tick = col({ type: "boolean" });
    expect(valueFromText(tick, "TRUE")).toBe(true);
    expect(valueFromText(tick, "no")).toBe(false);
    expect(valueFromText(tick, "maybe")).toBeUndefined();
  });

  it("keeps a select to its options", () => {
    const status = col({ type: "select", options: ["A", "B"] });
    expect(valueFromText(status, "B")).toBe("B");
    expect(valueFromText(status, "C")).toBeUndefined();
  });

  it("uses the row's own options when the column has rowOptions", () => {
    const status = col({
      type: "select",
      options: ["A", "B"],
      rowOptions: (row) => (row.kind === "bought" ? ["Ordered", "Arrived"] : ["A", "B"]),
    });
    const bought = { id: "1", kind: "bought" } as Row;
    const made = { id: "2", kind: "made" } as Row;
    expect(valueFromText(status, "Arrived", bought)).toBe("Arrived");
    expect(valueFromText(status, "A", bought)).toBeUndefined();
    expect(valueFromText(status, "Arrived", made)).toBeUndefined();
  });

  it("keeps text as typed, and ignores buttons and pictures", () => {
    expect(valueFromText(col({ type: "string" }), " keep spaces ")).toBe(" keep spaces ");
    expect(valueFromText(col({ type: "button" }), "x")).toBeUndefined();
    expect(valueFromText(col({ type: "image" }), "x")).toBeUndefined();
  });
});

describe("Excel-like grid helpers", () => {
  it("lists the cells of overlapping ranges once", () => {
    const cells = cellsOf([{ top: 0, left: 0, bottom: 1, right: 1 }, { top: 1, left: 1, bottom: 1, right: 2 }]);
    expect(cells).toHaveLength(5);
    expect(inAnyRange([{ top: 0, left: 0, bottom: 1, right: 1 }], 1, 1)).toBe(true);
  });

  it("counts non-empty cells and sums only numbers in number columns (Excel's status bar)", () => {
    const s = selectionStats([
      { value: 12, numeric: true },
      { value: "3.5", numeric: true },
      { value: "", numeric: true },
      { value: "Noa", numeric: false },
      { value: "7", numeric: false },
    ]);
    expect(s).toEqual({ count: 4, numbers: 2, sum: 15.5, average: 7.75 });
    expect(selectionStats([{ value: "x", numeric: false }]).average).toBeNull();
  });

  it("fills down or right from the selection's corner, repeating the source", () => {
    const src = { top: 2, left: 1, bottom: 3, right: 1 };
    expect(fillTarget(src, { row: 3, col: 1 })).toBeNull();
    const down = fillTarget(src, { row: 6, col: 2 })!;
    expect(down).toEqual({ range: { top: 4, bottom: 6, left: 1, right: 1 }, down: true });
    expect(fillSourceOf(src, true, { row: 4, col: 1 })).toEqual({ row: 2, col: 1 });
    expect(fillSourceOf(src, true, { row: 5, col: 1 })).toEqual({ row: 3, col: 1 });
    expect(fillTarget(src, { row: 3, col: 4 })).toEqual({ range: { top: 2, bottom: 3, left: 2, right: 4 }, down: false });
  });

  it("clears text and numbers, unticks, and leaves lists alone (Delete)", () => {
    expect(clearedText({ key: "a", label: "A", type: "string" })).toBe("");
    expect(clearedText({ key: "a", label: "A", type: "number" })).toBe("");
    expect(clearedText({ key: "a", label: "A", type: "boolean" })).toBe("FALSE");
    expect(clearedText({ key: "a", label: "A", type: "select", options: ["x"] })).toBeUndefined();
  });
});
