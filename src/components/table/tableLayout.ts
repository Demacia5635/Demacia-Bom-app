import type { SortConfig } from "../Table";

/**
 * A Table's layout as remembered in this browser (QW7/QW8), under
 * "table:<storageKey>": column widths, order, sort and hidden columns.
 * Only tables given a storageKey remember it (the website's BOM and
 * work-order tables, not the extension panel).
 */
export interface TableLayout {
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

/** Indent per tree level, in px. */
export const TREE_INDENT = 16;
/** The expand arrow (or its empty place), in px (.expand-toggle / .expand-placeholder). */
const TREE_ARROW = 32;
/** Text a tree row's name always keeps, however deep it is. */
const TREE_TEXT = 100;

/**
 * The tree column's narrowest width: the deepest shown row's indent, the
 * arrow and room for its name, so deep rows never lose the name.
 */
export function treeColumnMinWidth(deepestLevel: number): number {
  return Math.max(0, deepestLevel) * TREE_INDENT + TREE_ARROW + TREE_TEXT;
}
