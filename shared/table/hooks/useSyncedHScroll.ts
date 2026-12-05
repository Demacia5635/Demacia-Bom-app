import { useEffect, useRef, useState } from "react";

/**
 * The bottom scrollbar under a Table: it scrolls with the table's wrapper
 * (both ways), and its spacer is as wide as the table. Put `wrapperRef` on the
 * scrolling wrapper and `bottomScrollRef` on the bottom bar; `tableWidth` is
 * the spacer's width.
 */
export function useSyncedHScroll() {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const bottomScrollRef = useRef<HTMLDivElement>(null);
  const [tableWidth, setTableWidth] = useState<number>(0);

  // Synchronize horizontal scrolling between the main table wrapper and the bottom scrollbar
  useEffect(() => {
    const wrapper = wrapperRef.current;
    const bottomScroll = bottomScrollRef.current;
    if (!wrapper || !bottomScroll) return;

    // One follows the other, never both at once: the side that's being echoed
    // ignores its echo, and values within 1 px count as equal (zoomed pages
    // have fractional scroll positions), so they can't bounce back and forth.
    let echo: { el: HTMLElement; at: number } | null = null;
    const follow = (from: HTMLElement, to: HTMLElement) => {
      const isEcho = echo !== null && echo.el === from && Math.abs(from.scrollLeft - echo.at) < 1;
      echo = null;
      if (isEcho || Math.abs(to.scrollLeft - from.scrollLeft) < 1) return;
      to.scrollLeft = from.scrollLeft;
      echo = { el: to, at: to.scrollLeft };
    };
    const handleWrapperScroll = () => follow(wrapper, bottomScroll);
    const handleBottomScroll = () => follow(bottomScroll, wrapper);

    wrapper.addEventListener('scroll', handleWrapperScroll, { passive: true });
    bottomScroll.addEventListener('scroll', handleBottomScroll, { passive: true });

    return () => {
      wrapper.removeEventListener('scroll', handleWrapperScroll);
      bottomScroll.removeEventListener('scroll', handleBottomScroll);
    };
  }, []);

  // Track table content width for the synced bottom scrollbar spacer. The
  // <table> is always mounted and the observer follows its size, so it's
  // created once (not again after every edit).
  useEffect(() => {
    const table = wrapperRef.current?.querySelector('table');
    if (!table) return;

    const updateWidth = () => {
      setTableWidth(table.scrollWidth);
    };

    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(table);
    return () => observer.disconnect();
  }, []);

  return { wrapperRef, bottomScrollRef, tableWidth };
}
