import { useEffect, type RefObject } from "react";

/**
 * Like Excel with frozen panes: when a sideways scroll ends with a column
 * partly hidden under the frozen columns, finish the scroll to that column's
 * nearer edge, so no column is left cut off ("G NO." with only the last
 * digits showing). Only after the user's own scrolling (wheel, touch, a
 * scrollbar, once it's let go), never after the table's (arrow keys, clicks).
 * The jump is instant, as in Excel (a smooth scroll would be cut short by the
 * synced bottom scrollbar).
 *
 * @param frozenCount Frozen columns after the row numbers (0 = no snapping).
 */
export function useColumnSnap(wrapperRef: RefObject<HTMLDivElement | null>, frozenCount: number) {
  useEffect(() => {
    const wrapper = wrapperRef.current;
    if (!wrapper || frozenCount <= 0) return;
    let held = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const snap = () => {
      if (held) return;
      const heads = wrapper.querySelectorAll<HTMLElement>("thead tr:first-child > th");
      // Where the frozen columns end on screen (th 0 is the row-number corner).
      // Measured, not from offsetLeft: a stuck (sticky) cell reports its moved position.
      const lastFrozen = heads[frozenCount];
      if (!lastFrozen) return;
      const boxRect = wrapper.getBoundingClientRect();
      const scale = wrapper.offsetWidth ? boxRect.width / wrapper.offsetWidth : 1; // CSS zoom
      const origin = boxRect.left + wrapper.clientLeft * scale;
      // In scroll px: the frozen columns' width, and where they end in the content.
      const frozenEdge = (lastFrozen.getBoundingClientRect().right - origin) / scale;
      const edge = wrapper.scrollLeft + frozenEdge;
      // th 0 is the row-number corner; then the frozen columns; then the rest.
      for (let i = 1 + frozenCount; i < heads.length; i++) {
        const th = heads[i];
        const box = th.getBoundingClientRect();
        const left = (box.left - origin) / scale + wrapper.scrollLeft;
        const right = left + box.width / scale;
        if (left >= edge) return;
        if (right <= edge) continue;
        const hidden = edge - left;
        const max = wrapper.scrollWidth - wrapper.clientWidth;
        const back = left - frozenEdge;
        const forward = right - frozenEdge;
        // At the far end there's no room to go forward: show the whole column instead.
        const goal = hidden <= (right - left) / 2 || forward > max + 1 ? back : forward;
        const target = Math.max(0, Math.min(goal, max));
        if (Math.abs(target - wrapper.scrollLeft) > 1) wrapper.scrollLeft = target;
        return;
      }
    };
    // Snap once the scroll has fully finished (a touchpad's coasting included),
    // never in the middle of one: "scrollend" where the browser has it, else a
    // longer pause. Once per gesture, so even a touchpad's small sideways drift
    // is just put back on the column line, never fought mid-scroll.
    const hasScrollEnd = "onscrollend" in window;
    let startLeft = wrapper.scrollLeft;
    // Only the user's own scrolling (wheel, touch, a scrollbar) snaps; the table's
    // scrolls (keeping the active cell in view) never do, so the two can't fight.
    let byUser = false;
    const finish = () => {
      const user = byUser;
      byUser = false;
      if (!user || Math.abs(wrapper.scrollLeft - startLeft) < 0.5) { startLeft = wrapper.scrollLeft; return; }
      snap();
      startLeft = wrapper.scrollLeft;
    };
    const onScroll = () => {
      if (!hasScrollEnd && !held) { clearTimeout(timer); timer = setTimeout(finish, 300); }
    };
    const onScrollEnd = () => { if (!held) finish(); };
    const onUserScroll = () => { byUser = true; };
    const onDown = (e: PointerEvent) => {
      // A scrollbar: the bottom strip, or the box's own bar (the event lands on the box itself).
      const t = e.target as HTMLElement;
      if (t === wrapper || t.closest?.(".table-hscroll")) { byUser = true; held = true; clearTimeout(timer); }
    };
    const onKey = () => { byUser = false; };
    const onUp = () => {
      if (!held) return;
      held = false;
      // Dropping the scrollbar or a resize handle: snap once things settle.
      clearTimeout(timer);
      timer = setTimeout(finish, hasScrollEnd ? 60 : 300);
    };

    // The far end: an empty strip after the last column, just wide enough that
    // fully scrolled, a column boundary sits exactly at the frozen edge. Without
    // it the last stretch can't line up and the column at the edge stays cut.
    // It doesn't move the columns or change the box's width, so it settles at once.
    const table = wrapper.querySelector<HTMLElement>("table");
    const fitEnd = () => {
      if (!table) return;
      const heads = wrapper.querySelectorAll<HTMLElement>("thead tr:first-child > th");
      const lastFrozen = heads[frozenCount];
      const last = heads[heads.length - 1];
      let spacer = 0;
      if (lastFrozen && last && heads.length > frozenCount + 1) {
        const box = wrapper.getBoundingClientRect();
        const scale = wrapper.offsetWidth ? box.width / wrapper.offsetWidth : 1; // CSS zoom
        const inner = box.left + wrapper.clientLeft * scale;
        /** An on-screen x as a position in the scrolled content (scroll px). */
        const x = (screen: number) => (screen - inner) / scale + wrapper.scrollLeft;
        // The frozen columns stick: their width is the same at any scroll.
        const frozenWidth = (lastFrozen.getBoundingClientRect().right - inner) / scale;
        const band = wrapper.clientWidth - frozenWidth;
        const end = x(last.getBoundingClientRect().right);
        if (end > wrapper.clientWidth + 0.5) {
          // The first column from which everything to the end fits in the band.
          for (let i = 1 + frozenCount; i < heads.length; i++) {
            const left = x(heads[i].getBoundingClientRect().left);
            if (end - left <= band + 0.5) { spacer = Math.max(0, band - (end - left)); break; }
          }
        }
      }
      const want = spacer > 0.5 ? `${spacer.toFixed(1)}px` : "";
      if (table.style.paddingRight !== want) table.style.paddingRight = want;
    };
    fitEnd();
    const ro = new ResizeObserver(fitEnd);
    ro.observe(wrapper);
    if (table) ro.observe(table);

    wrapper.addEventListener("scroll", onScroll, { passive: true });
    wrapper.addEventListener("scrollend", onScrollEnd);
    wrapper.addEventListener("wheel", onUserScroll, { passive: true });
    wrapper.addEventListener("touchstart", onUserScroll, { passive: true });
    wrapper.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("pointercancel", onUp, true);
    return () => {
      ro.disconnect();
      if (table) table.style.paddingRight = "";
      clearTimeout(timer);
      wrapper.removeEventListener("scroll", onScroll);
      wrapper.removeEventListener("scrollend", onScrollEnd);
      wrapper.removeEventListener("wheel", onUserScroll);
      wrapper.removeEventListener("touchstart", onUserScroll);
      wrapper.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("pointerup", onUp, true);
      window.removeEventListener("pointercancel", onUp, true);
    };
  }, [wrapperRef, frozenCount]);
}
