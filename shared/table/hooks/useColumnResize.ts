import { useEffect, useState, type RefObject } from "react";
import type { ColumnConfig } from "../Table";
import { userWidthOf } from "../tableLayout";

/**
 * A Table's column widths: set by dragging a header's edge (handleResizeStart:
 * the edge follows the pointer, and scrolls the table near its right edge) or by the caller (setColumnWidths, e.g. a
 * double-click fit). Until the user sizes it, the last column fills the space
 * left in the wrapper (autoLastColWidth).
 */
/**
 * The width while dragging a column's edge: it follows the pointer 1:1 (no
 * speed-up), plus what the table scrolled under a column that scrolls (so the
 * edge stays under the pointer), never under `min`.
 */
export function dragWidth({ startWidth, startX, x, scrolled, min }: { startWidth: number; startX: number; x: number; scrolled: number; min: number }): number {
  return Math.max(min, Math.round(startWidth + (x - startX) + scrolled));
}

/** Within this many px of the table's right edge, dragging scrolls it. */
const EDGE_ZONE = 40;
/** The most it scrolls in one frame, in px. */
const MAX_EDGE_STEP = 20;

/** How far to scroll the table this frame while dragging near its right edge (0 elsewhere). */
export function edgeScrollStep(x: number, wrapperRight: number): number {
  const into = x - (wrapperRight - EDGE_ZONE);
  if (into <= 0) return 0;
  return Math.round(Math.min(MAX_EDGE_STEP, (into / EDGE_ZONE) * MAX_EDGE_STEP));
}

export function useColumnResize(
  columns: ColumnConfig[],
  wrapperRef: RefObject<HTMLDivElement | null>,
  defaultColWidth: number,
  minLastColWidth: number,
  /** Remembered widths (QW7). */
  initialWidths: Record<string, number> = {}
) {
  const [columnWidths, setColumnWidths] = useState<Record<string, number>>(initialWidths);
  const [autoLastColWidth, setAutoLastColWidth] = useState<number | null>(null);

  useEffect(() => {
      const wrapper = wrapperRef.current;
      if (!wrapper) return;

      // No columns: no last column to fit (its width is never asked for).
      const lastCol = columns[columns.length - 1];
      if (!lastCol) return;

      const recompute = () => {
          if (Object.prototype.hasOwnProperty.call(columnWidths, lastCol.key)) {
              setAutoLastColWidth(null);
              return;
          }

          const othersWidth = columns
              .slice(0, -1)
              .reduce((sum, c) => sum + (userWidthOf(c, columnWidths) || c.width || defaultColWidth), 0);

          const available = wrapper.clientWidth - othersWidth;
          setAutoLastColWidth(Math.max(minLastColWidth, available));
      };

      recompute();

      const ro = new ResizeObserver(recompute);
      ro.observe(wrapper);
      return () => ro.disconnect();
  }, [columns, columnWidths, defaultColWidth, minLastColWidth, wrapperRef]);

  /** `min`: the narrowest the column can go (10 characters, Table's minWidthOf). */
  const handleResizeStart = (e: React.PointerEvent, key: string, min = 60) => {
      e.stopPropagation();
      e.preventDefault();

      const th = (e.target as HTMLElement).closest('th');
      if (!th) return;

      const table = th.closest('table');
      const colIndex = Array.from(th.parentNode?.children || []).indexOf(th);
      const colElement = table?.querySelector('colgroup')?.children[colIndex] as HTMLElement;

      const initialWidth = colElement ? colElement.getBoundingClientRect().width : th.getBoundingClientRect().width;
      const startX = e.clientX;
      // The table is as wide as its columns add up to (Table sets that width): it grows and
      // shrinks with this one. Not its measured width: that includes the padding the
      // column snap adds at its end (useColumnSnap), which would be spread over the columns.
      const startTableWidth = table ? parseFloat(table.style.width) || table.getBoundingClientRect().width : 0;
      // While dragging, the widths are set on the page directly; when it ends they go back
      // as they were and Table renders the new width. Otherwise a width Table changes
      // (a frozen column capped on a narrow table, a minimum) would stay as dragged, and
      // the frozen columns' offsets would no longer match it.
      // The header row keeps its height while dragging: a title wrapping onto another line
      // as the column narrows would otherwise move every row up and down. It settles on release.
      const headerHeight = th.getBoundingClientRect().height;
      if (table) {
          table.style.setProperty('--th-lock', `${headerHeight}px`);
          table.classList.add('tbl-resizing');
      }
      const startColStyle = colElement?.style.width ?? '';
      const startTableStyle = table?.style.width ?? '';
      // Frozen cells right of this column move with its edge while dragging.
      const frozenAfter = table
          ? Array.from(table.querySelectorAll<HTMLElement>('.cell-frozen')).filter((cell) => {
                const index = cell.tagName === 'TH' ? Array.from(cell.parentNode?.children || []).indexOf(cell) : Number(cell.dataset.c) + 1;
                return index > colIndex;
            }).map((cell) => ({ cell, left: cell.style.left, start: parseFloat(cell.style.left) || 0 }))
          : [];
      const wrapper = th.closest('.table-wrapper') as HTMLElement | null;
      // A frozen column sticks to the left: scrolling doesn't move its edge, so it never auto-scrolls.
      const frozen = th.classList.contains('cell-frozen');
      // Read once: the table doesn't move while dragging (no layout reads per frame).
      const wrapperRight = wrapper ? wrapper.getBoundingClientRect().right : Infinity;
      const startScroll = wrapper ? wrapper.scrollLeft : 0;

      let currentWidth = initialWidth;
      let latestClientX = startX;
      let isActive = true;
      let rafId: number | null = null;

      const targetElement = e.target as HTMLElement;
      targetElement.setPointerCapture(e.pointerId);

      const applyWidth = (w: number) => {
          if (w === currentWidth) return;
          currentWidth = w;
          if (colElement) colElement.style.width = `${currentWidth}px`;
          if (table) table.style.width = `${startTableWidth + currentWidth - initialWidth}px`;
          for (const f of frozenAfter) f.cell.style.left = `${f.start + currentWidth - initialWidth}px`;
      };

      const tick = () => {
          if (!isActive) return;
          // Read before writing anything this frame (no forced reflow).
          let scroll = wrapper ? wrapper.scrollLeft : 0;
          // Near the table's right edge, a column that scrolls keeps growing: the table scrolls
          // under the pointer and the edge stays with it.
          const step = frozen || !wrapper ? 0 : edgeScrollStep(latestClientX, wrapperRight);
          if (step > 0 && wrapper) {
              wrapper.scrollLeft = scroll + step;
              scroll += step;
          }
          applyWidth(dragWidth({ startWidth: initialWidth, startX, x: latestClientX, scrolled: frozen ? 0 : scroll - startScroll, min }));
          rafId = requestAnimationFrame(tick);
      };

      const onPointerMove = (moveEvent: PointerEvent) => {
          latestClientX = moveEvent.clientX;
      };

      // Ends the resize once, however the pointer is let go: released, cancelled
      // (touch scroll, alt-tab, the element removed) or its capture lost.
      // Otherwise the column would keep following the pointer.
      const END_EVENTS = ['pointerup', 'pointercancel', 'lostpointercapture'] as const;
      const endResize = (endEvent: PointerEvent) => {
          if (!isActive) return;
          isActive = false;
          if (rafId !== null) cancelAnimationFrame(rafId);
          targetElement.removeEventListener('pointermove', onPointerMove);
          for (const type of END_EVENTS) targetElement.removeEventListener(type, endResize);
          if (targetElement.hasPointerCapture(endEvent.pointerId)) targetElement.releasePointerCapture(endEvent.pointerId);

          if (colElement) colElement.style.width = startColStyle;
          if (table) {
              table.style.width = startTableStyle;
              table.classList.remove('tbl-resizing');
              table.style.removeProperty('--th-lock');
          }
          for (const f of frozenAfter) f.cell.style.left = f.left;

          setColumnWidths(prev => ({ ...prev, [key]: currentWidth }));
      };

      targetElement.addEventListener('pointermove', onPointerMove);
      for (const type of END_EVENTS) targetElement.addEventListener(type, endResize);
      rafId = requestAnimationFrame(tick);
  };


  return { columnWidths, setColumnWidths, autoLastColWidth, handleResizeStart };
}
