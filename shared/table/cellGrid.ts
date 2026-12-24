/**
 * Excel-style cell ranges for Table (opt-in `cellSelection`): the clipboard's
 * tab-separated text, and turning pasted text into a column's value. Pure
 * functions, so they can be tested.
 */
import type { CellValue, ColumnConfig, RowData } from "./Table";

/** A cell by its shown row and column index. */
export interface CellPos {
  row: number;
  col: number;
}

/** A rectangle of cells, corners included. */
export interface CellRange {
  top: number;
  left: number;
  bottom: number;
  right: number;
}

export function rangeOf(a: CellPos, b: CellPos): CellRange {
  return {
    top: Math.min(a.row, b.row),
    bottom: Math.max(a.row, b.row),
    left: Math.min(a.col, b.col),
    right: Math.max(a.col, b.col),
  };
}

export const inRange = (r: CellRange, row: number, col: number) =>
  row >= r.top && row <= r.bottom && col >= r.left && col <= r.right;

/** Clipboard text as rows of cells (Excel copies rows as lines, cells split by tabs). */
export function parseClipboardGrid(text: string): string[][] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  if (lines.length > 1 && lines[lines.length - 1] === "") lines.pop(); // Excel ends with a newline
  return lines.map((line) => line.split("\t"));
}

/** Cells as clipboard text: tabs between cells, newlines between rows. */
export function formatClipboardGrid(grid: string[][]): string {
  return grid.map((cells) => cells.map((c) => c.replace(/[\t\n\r]+/g, " ")).join("\t")).join("\n");
}

/** A cell's value as copied text (ticks as TRUE / FALSE, like Excel). */
export function cellText(col: ColumnConfig, value: unknown): string {
  if (col.type === "boolean") return value ? "TRUE" : "FALSE";
  if (value === null || value === undefined) return "";
  return String(value);
}

/**
 * The text a cell shows for its value: the column's `shown` (from the whole
 * row), else its `display` (e.g. a part
 * type's translated label instead of its stored key), "" for an empty value
 * or a blank zero (blankZero). The placeholder ("—") isn't included. Used by
 * the cell itself and by exports (web/util/export/exportCsv.ts), so a file
 * says what the table says.
 */
export function shownText<T extends RowData>(col: ColumnConfig<T>, value: unknown, row?: T): string {
  if (col.shown && row) return col.shown(row);
  if (col.type === "number" && col.blankZero && (value === 0 || value === "0" || value == null || value === "")) return "";
  if (value === null || value === undefined || value === "") return "";
  return col.display ? col.display(String(value), row) : String(value);
}

/**
 * Pasted / filled text as the value for `col`, or undefined when it doesn't
 * fit (the cell is left as it is): numbers like the table's own check, ticks
 * from TRUE/FALSE, yes/no, 1/0, x; a select only one of its options.
 */
export function valueFromText<T extends RowData>(col: ColumnConfig<T>, text: string, row?: T): CellValue | undefined {
  const t = text.trim();
  switch (col.type) {
    case "boolean": {
      const v = t.toLowerCase();
      if (["true", "yes", "1", "x", "✓", "v"].includes(v)) return true;
      if (["false", "no", "0", ""].includes(v)) return false;
      return undefined;
    }
    case "number": {
      if (t === "") return "0";
      if (col.key === "quantity" || col.key === "revision") return /^\d+$/.test(t) ? String(parseInt(t, 10)) : undefined;
      return /^-?(\d+\.?\d*|\.\d+)$/.test(t) ? String(Number(t)) : undefined;
    }
    case "select":
      // The row's own choices when the column has them (rowOptions), else the column's.
      return ((row && col.rowOptions?.(row)) ?? col.options)?.includes(t) ? t : undefined;
    case "string":
      return text;
    default:
      return undefined; // buttons and pictures aren't values
  }
}

/** Several ranges (Ctrl+click adds one), the last being the current one. */
export const inAnyRange = (ranges: readonly CellRange[], row: number, col: number) => ranges.some((r) => inRange(r, row, col));

/** Every cell of the ranges once (overlaps counted once), row by row. */
export function cellsOf(ranges: readonly CellRange[]): CellPos[] {
  const seen = new Set<string>();
  const out: CellPos[] = [];
  for (const r of ranges)
    for (let row = r.top; row <= r.bottom; row++)
      for (let col = r.left; col <= r.right; col++) {
        const k = `${row}:${col}`;
        if (seen.has(k)) continue;
        seen.add(k);
        out.push({ row, col });
      }
  return out;
}

/** Excel's status bar: Count of non-empty cells; Sum and Average of the numbers among them. */
export interface SelectionStats {
  count: number;
  numbers: number;
  sum: number;
  average: number | null;
}

export function selectionStats(values: { value: unknown; numeric: boolean }[]): SelectionStats {
  let count = 0, numbers = 0, sum = 0;
  for (const { value, numeric } of values) {
    if (value === null || value === undefined || value === "" || value === false) continue;
    count++;
    if (!numeric) continue;
    const n = typeof value === "number" ? value : Number(value);
    if (String(value).trim() !== "" && Number.isFinite(n)) {
      numbers++;
      sum += n;
    }
  }
  return { count, numbers, sum, average: numbers ? sum / numbers : null };
}

/**
 * The fill handle: dragging the selection's corner from `source` to the cell
 * `to` fills down (or right, when the pointer went further sideways than
 * down) by repeating the source's rows (or columns). Returns the cells to
 * write, without the source itself, or null when the pointer is inside it.
 */
export function fillTarget(source: CellRange, to: CellPos): { range: CellRange; down: boolean } | null {
  const below = to.row - source.bottom;
  const right = to.col - source.right;
  if (below <= 0 && right <= 0) return null;
  if (below >= right) return { range: { top: source.bottom + 1, bottom: to.row, left: source.left, right: source.right }, down: true };
  return { range: { top: source.top, bottom: source.bottom, left: source.right + 1, right: to.col }, down: false };
}

/** The source cell a filled cell copies (the source repeats). */
export function fillSourceOf(source: CellRange, down: boolean, cell: CellPos): CellPos {
  const h = source.bottom - source.top + 1;
  const w = source.right - source.left + 1;
  return down
    ? { row: source.top + ((cell.row - source.top) % h), col: cell.col }
    : { row: cell.row, col: source.left + ((cell.col - source.left) % w) };
}

/** Text that clears a cell (Delete), or undefined when the column has no empty value (a select keeps its choice). */
export function clearedText(col: ColumnConfig): string | undefined {
  if (col.type === "string" || col.type === "number") return "";
  if (col.type === "boolean") return "FALSE";
  return undefined;
}
