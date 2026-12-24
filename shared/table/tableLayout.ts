import type { SortConfig } from "./Table";

/**
 * A Table's layout as remembered in this browser (QW7/QW8), under
 * "table:<storageKey>": column widths, order, sort and hidden columns.
 * Only tables given a storageKey remember it (the website's BOM and
 * work-order tables, not the extension panel).
 */
interface TableLayout {
  widths?: Record<string, number>;
  order?: string[];
  sort?: SortConfig | null;
  hidden?: string[];
}

const keyOf = (storageKey: string) => `table:${storageKey}`;

export function readTableLayout(storageKey: string | undefined): TableLayout {
  if (!storageKey) return {};
  try {
    const saved = JSON.parse(localStorage.getItem(keyOf(storageKey)) || "{}");
    return saved && typeof saved === "object" ? saved : {};
  } catch {
    return {};
  }
}

export function writeTableLayout(storageKey: string, layout: TableLayout): void {
  try {
    localStorage.setItem(keyOf(storageKey), JSON.stringify(layout));
  } catch {
    /* storage unavailable (private window): just not remembered */
  }
}

export function clearTableLayout(storageKey: string): void {
  try {
    localStorage.removeItem(keyOf(storageKey));
  } catch {
    /* nothing to clear */
  }
}

/**
 * The column that shows the tree (each row's indent and expand toggle): the
 * first one that isn't a picture, since indenting a picture pushes it out of
 * its cell (the user's rule, 2026-12-05: the avatar is always fully visible).
 */
export function treeColumnIndexOf(columns: readonly { type?: string }[]): number {
  return Math.max(0, columns.findIndex((col) => col.type !== "image"));
}

/**
 * On a narrow table the frozen columns share at most half its width, so the
 * other half is left for the columns that scroll (QW25). Narrowest first: a
 * column under its share keeps its width and leaves the rest to the others.
 * A picture column is just wide enough for its 32 px picture (never cut).
 */
/** A frozen picture column on a narrow table: the 32 px picture with room around it. */
const NARROW_IMAGE_WIDTH = 56;

export function narrowFrozenWidths(
  frozen: readonly { key: string; width: number; image?: boolean; min?: number }[],
  tableWidth: number
): Map<string, number> {
  const widths = new Map<string, number>();
  const sorted = [...frozen].sort((a, b) => a.width - b.width);
  let budget = Math.floor(tableWidth / 2);
  sorted.forEach((col, i) => {
    const width = col.image
      ? Math.min(col.width, NARROW_IMAGE_WIDTH)
      : Math.max(col.min ?? 48, Math.min(col.width, Math.floor(budget / (sorted.length - i))));
    widths.set(col.key, width);
    budget -= width;
  });
  return widths;
}

/**
 * Whether a column can be resized by dragging its header's edge. A picture
 * column can't (the user, 2026-12-24): it keeps its default width.
 */
export function isResizableColumn(col: { type?: string }): boolean {
  return col.type !== "image";
}

/**
 * The width the user set for a column (dragged, fitted or remembered), or
 * undefined: none set, or a column that can't be resized (a width saved for
 * a picture column before is ignored).
 */
export function userWidthOf(col: { key: string; type?: string }, widths: Readonly<Record<string, number>>): number | undefined {
  return isResizableColumn(col) ? widths[col.key] : undefined;
}

/** Indent per tree level, in px. */
export const TREE_INDENT = 16;
/** The expand arrow (or its empty place), in px (.expand-toggle / .expand-placeholder). */
const TREE_ARROW = 32;
/** Text a tree row's name always keeps, however deep it is (when 10 characters can't be measured). */
const TREE_TEXT = 100;

/**
 * The tree column's narrowest width: the deepest shown row's indent, the
 * arrow and room for its name (`text`, 10 characters and the cell's right
 * padding), so deep rows never lose the name.
 */
export function treeColumnMinWidth(deepestLevel: number, text: number = TREE_TEXT): number {
  return Math.max(0, deepestLevel) * TREE_INDENT + TREE_ARROW + text;
}

/** A cell's padding, left + right (.td-content-wrapper). */
export const CELL_PADDING = 24;
/** 10 characters of cell text (0.875rem), when the font can't be measured. */
const TEN_CHARS_FALLBACK = 80;

/** A tick column: the 16 px checkbox and the cell's padding. */
const CHECKBOX_COLUMN_MIN = 48;
/** A button column: as narrow as columns could always go (the button's label is cut with "…"). */
const BUTTON_COLUMN_MIN = 60;

/**
 * The narrowest a column can be: 10 characters of its text, whatever is in it
 * (longer values are cut with "…" and shown whole on hover; the user's rule,
 * 2026-12-24). Columns without text never get wider for it: a picture column
 * just fits its 32 px picture, a tick column its checkbox, and a button
 * column keeps the old 60 px.
 * `tenChars`: the measured width of 10ch in the table's font (0 = unknown).
 */
export function minColumnWidth(tenChars: number, type?: string): number {
  if (type === "image") return NARROW_IMAGE_WIDTH;
  if (type === "boolean") return CHECKBOX_COLUMN_MIN;
  if (type === "button") return BUTTON_COLUMN_MIN;
  return Math.ceil((tenChars > 0 ? tenChars : TEN_CHARS_FALLBACK) + CELL_PADDING);
}

/**
 * The widths shown: each at least its minimum (so widths saved before the
 * minimum existed still load), and the last column takes any room left so
 * the table always fills its box. The table is exactly as wide as these add
 * up to, so a narrowed column stays narrow (no width handed back to it).
 */
export function fitColumnWidths(widths: readonly number[], mins: readonly number[], available: number): number[] {
  const shown = widths.map((w, i) => Math.max(w, mins[i] ?? 0));
  const total = shown.reduce((sum, w) => sum + w, 0);
  if (shown.length > 0 && available > total) shown[shown.length - 1] += available - total;
  return shown;
}
