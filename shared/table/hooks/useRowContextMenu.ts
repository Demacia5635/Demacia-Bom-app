import { useEffect, useRef, useState, type MouseEvent } from "react";

interface RowContextMenu<Row> {
  x: number;
  y: number;
  row: Row;
  /** The column of the cell right-clicked (its data-col-key), if any. */
  colKey?: string;
}

/**
 * A page's own right-click menu on Table rows (the BOM and work-order pages):
 * `openFor` goes on the table's onContextMenuCapture; a press outside the menu,
 * Escape, scrolling or resizing closes it (closeMenuOnOutsideEvents); closed by
 * one of its items or Escape, the table gets focus back. On a merged cell (rowSpan, e.g. a CNC job's Links) the menu
 * is for the row at the height clicked, not the group's first row.
 */
/**
 * The table row a right-click is on, or null: outside any row, or on the
 * header row, whose own menu (Move Left / Right, Columns…, Reset columns) must
 * get the event instead.
 */
export function bodyRowOf(target: Pick<Element, "closest">): Element | null {
  if (target.closest("thead")) return null;
  return target.closest(".table-tr, tr");
}

export function useRowContextMenu<Row>() {
  const [menu, setMenu] = useState<RowContextMenu<Row> | null>(null);
  /** The table (its grid) the menu was opened on, to give the keyboard back to. */
  const returnTo = useRef<HTMLElement | null>(null);
  /** False when the menu closed by a press elsewhere: that press decides where focus goes. */
  const giveBack = useRef(true);

  // Open, it closes on a press outside it (in the capture phase, so a click a
  // page handles itself can't keep it open), Escape, scrolling and resizing.
  const isOpen = menu !== null;
  useEffect(() => {
    if (!isOpen) return;
    giveBack.current = true;
    const stop = closeMenuOnOutsideEvents((reason) => {
      giveBack.current = reason === "escape" || reason === "scroll";
      setMenu(null);
    });
    return () => {
      stop();
      // Closed by one of its items or Escape: the table gets the keyboard back
      // (Ctrl+Z, arrows) with its selection, unless the item moved focus on
      // purpose (a dialog it opened).
      const el = returnTo.current;
      if (!giveBack.current || !el) return;
      requestAnimationFrame(() => {
        const now = document.activeElement;
        const dialogOpen = !!document.querySelector('[role="dialog"], [aria-modal="true"], dialog[open]');
        if (el.isConnected && !dialogOpen && (!now || now === document.body || now.closest(".context-menu"))) el.focus({ preventScroll: true });
      });
    };
  }, [isOpen]);

  /** `rowOf` finds the row a <tr> shows (by the data-row-id Table puts on it). */
  const openFor = (e: MouseEvent<HTMLElement>, rowOf: (tr: Element) => Row | undefined) => {
    const target = e.target as HTMLElement;
    let rowEl = bodyRowOf(target);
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

    returnTo.current = target.closest<HTMLElement>('[role="grid"]') ?? (document.activeElement instanceof HTMLElement && document.activeElement !== document.body ? document.activeElement : null);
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
export function closeMenuOnOutsideEvents(close: (reason: "press" | "escape" | "scroll" | "resize" | "blur") => void): () => void {
  const onPress = (e: Event) => {
    if (!(e.target as Element | null)?.closest?.(".context-menu")) close("press");
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === "Escape") close("escape");
  };
  const onScroll = () => close("scroll");
  const onResize = () => close("resize");
  const onBlur = () => close("blur");
  window.addEventListener("pointerdown", onPress, true);
  window.addEventListener("keydown", onKey);
  window.addEventListener("scroll", onScroll, true);
  window.addEventListener("resize", onResize);
  window.addEventListener("blur", onBlur);
  return () => {
    window.removeEventListener("pointerdown", onPress, true);
    window.removeEventListener("keydown", onKey);
    window.removeEventListener("scroll", onScroll, true);
    window.removeEventListener("resize", onResize);
    window.removeEventListener("blur", onBlur);
  };
}
