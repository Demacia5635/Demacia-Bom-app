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
      const origin = wrapper.getBoundingClientRect().left + wrapper.clientLeft;
      const frozenEdge = lastFrozen.getBoundingClientRect().right - origin;
      const edge = wrapper.scrollLeft + frozenEdge;
      // th 0 is the row-number corner; then the frozen columns; then the rest.
      for (let i = 1 + frozenCount; i < heads.length; i++) {
        const th = heads[i];
        const box = th.getBoundingClientRect();
        const left = box.left - origin + wrapper.scrollLeft;
        const right = left + box.width;
        if (left >= edge) return;
        if (right <= edge) continue;
        const hidden = edge - left;
        const max = wrapper.scrollWidth - wrapper.clientWidth;
        const back = left - frozenEdge;
        const forward = right - frozenEdge;
        // At the far end there's no room to go forward: show the whole column instead.
        const goal = hidden <= box.width / 2 || forward > max + 1 ? back : forward;
        const target = Math.max(0, Math.min(goal, max));
        if (Math.abs(target - wrapper.scrollLeft) > 1) wrapper.scrollLeft = target;
        return;
      }
    };
    // Snap once the scroll has fully finished (a touchpad's coasting included),
    // never in the middle of one: "scrollend" where the browser has it, else a
    // longer pause. Small sideways drift (a touchpad's vertical scroll) is ignored.
    const hasScrollEnd = "onscrollend" in window;
    let startLeft = wrapper.scrollLeft;
    // Only the user's own scrolling (wheel, touch, a scrollbar) snaps; the table's
    // scrolls (keeping the active cell in view) never do, so the two can't fight.
    let byUser = false;
    const finish = () => {
      const user = byUser;
      byUser = false;
      if (!user) { startLeft = wrapper.scrollLeft; return; }
      if (Math.abs(wrapper.scrollLeft - startLeft) < 8) return;
      startLeft = wrapper.scrollLeft;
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

    wrapper.addEventListener("scroll", onScroll, { passive: true });
    wrapper.addEventListener("scrollend", onScrollEnd);
    wrapper.addEventListener("wheel", onUserScroll, { passive: true });
    wrapper.addEventListener("touchstart", onUserScroll, { passive: true });
    wrapper.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("pointerup", onUp, true);
    window.addEventListener("pointercancel", onUp, true);
    return () => {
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
