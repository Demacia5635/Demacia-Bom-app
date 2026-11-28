import { useEffect, useState, type MouseEvent } from "react";

export interface RowContextMenu<Row> {
  x: number;
  y: number;
  row: Row;
  /** The column of the cell right-clicked (its data-col-key), if any. */
  colKey?: string;
}

/**
 * A page's own right-click menu on Table rows (the BOM and work-order pages):
 * `openFor` goes on the table's onContextMenuCapture; a press outside the menu,
 * Escape, scrolling or resizing closes it (closeMenuOnOutsideEvents). On a merged cell (rowSpan, e.g. a CNC job's Links) the menu
 * is for the row at the height clicked, not the group's first row.
 */
export function useRowContextMenu<Row>() {
  const [menu, setMenu] = useState<RowContextMenu<Row> | null>(null);

  // Open, it closes on a press outside it (in the capture phase, so a click a
  // page handles itself can't keep it open), Escape, scrolling and resizing.
  const isOpen = menu !== null;
  useEffect(() => {
    if (!isOpen) return;
    return closeMenuOnOutsideEvents(() => setMenu(null));
  }, [isOpen]);

  /** `rowOf` finds the row a <tr> shows (by the data-row-id Table puts on it). */
  const openFor = (e: MouseEvent<HTMLElement>, rowOf: (tr: Element) => Row | undefined) => {
    const target = e.target as HTMLElement;
    let rowEl = target.closest(".table-tr, tr");
    if (!rowEl) return;

    e.preventDefault();
    e.stopPropagation();

    const mergedCell = target.closest("td[rowspan]");
    if (mergedCell && rowEl.contains(mergedCell)) {
      let tr: Element | null = rowEl;
      for (let i = 0; tr && i < (mergedCell as HTMLTableCellElement).rowSpan; i++, tr = tr.nextElementSibling) {
        const box = tr.getBoundingClientRect();
        if (e.clientY >= box.top && e.clientY < box.bottom) {
          rowEl = tr;
          break;
        }
      }
    }

    const row = rowOf(rowEl);
    const colKey = target.closest("[data-col-key]")?.getAttribute("data-col-key") ?? undefined;
    if (row) setMenu({ x: e.clientX, y: e.clientY, row, colKey });
  };

  return { menu, openFor, close: () => setMenu(null) };
}

/**
 * Closes an open right-click menu (any element with class "context-menu") on
 * a press outside it, Escape, scrolling or resizing. Returns the cleanup.
 * Presses use the capture phase, so a handler that stops a click can't keep
 * the menu open; a press inside the menu is left to its buttons.
 */
export function closeMenuOnOutsideEvents(close: () => void): () => void {
  const onPress = (e: Event) => {
    if (!(e.target as Element | null)?.closest?.(".context-menu")) close();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") close();
  };
  window.addEventListener("pointerdown", onPress, true);
  window.addEventListener("keydown", onKey);
  window.addEventListener("scroll", close, true);
  window.addEventListener("resize", close);
  window.addEventListener("blur", close);
  return () => {
    window.removeEventListener("pointerdown", onPress, true);
    window.removeEventListener("keydown", onKey);
    window.removeEventListener("scroll", close, true);
    window.removeEventListener("resize", close);
    window.removeEventListener("blur", close);
  };
}
