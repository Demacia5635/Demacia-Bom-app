import { useEffect, useState, type RefObject } from "react";

/**
 * Sticky header: the table must scroll inside its own box for the header to
 * stay pinned, so the box is sized to reach the bottom of the window, leaving
 * room under it for what follows (the synced scrollbar, the status bar), measured.
 * That way the page itself doesn't scroll: only the table does. When the
 * window is too short for that (under about 300 px left for the table), it's
 * as tall as the window under the top bar instead, and the page scrolls to it.
 * Returns that height (null when `stickyHeader` is off or not measured yet).
 */
const px = (v: string) => parseFloat(v) || 0;

/** The height the page lays out under `el`: what follows it, and its ancestors' bottom paddings, borders and margins. */
function spaceBelow(el: HTMLElement): number {
  let total = 0;
  let node: HTMLElement | null = el;
  while (node && node !== document.documentElement) {
    const cs = getComputedStyle(node);
    if (node !== el) total += px(cs.paddingBottom) + px(cs.borderBottomWidth);
    total += px(cs.marginBottom);
    const parent: HTMLElement | null = node.parentElement;
    const pcs = parent ? getComputedStyle(parent) : null;
    // In a row (flex row, grid) the siblings sit beside it, not under it.
    const stacked = !pcs || (pcs.display.includes("flex") ? pcs.flexDirection.startsWith("column") : !pcs.display.includes("grid"));
    if (stacked) {
      for (let sib = node.nextElementSibling as HTMLElement | null; sib; sib = sib.nextElementSibling as HTMLElement | null) {
        const scs = getComputedStyle(sib);
        if (scs.position === "absolute" || scs.position === "fixed" || scs.display === "none") continue;
        total += sib.getBoundingClientRect().height + px(scs.marginTop) + px(scs.marginBottom);
      }
    }
    node = parent;
  }
  return total;
}

export function useStickyFit(wrapperRef: RefObject<HTMLDivElement | null>, stickyHeader: boolean, below = 0) {
  const [fitHeight, setFitHeight] = useState<number | null>(null);
  useEffect(() => {
    if (!stickyHeader) return;
    const fit = () => {
      const wrapper = wrapperRef.current;
      if (!wrapper) return;
      const top = wrapper.getBoundingClientRect().top + window.scrollY;
      // Everything under the box (the synced scrollbar, the status bar, the
      // page's paddings and margins), measured, so the page is exactly one
      // window tall: no page scrollbar that could come and go and shake the layout.
      const toBottom = Math.floor(window.innerHeight - top - spaceBelow(wrapper));
      const fullScreen = window.innerHeight - 48 /* the top bar */ - 32 - below; // below: the status bar's room
      setFitHeight(toBottom >= 300 ? toBottom : Math.max(200, fullScreen));
    };
    fit();
    window.addEventListener('resize', fit);
    const ro = new ResizeObserver(fit);
    if (wrapperRef.current?.parentElement) ro.observe(wrapperRef.current.parentElement);
    return () => {
      window.removeEventListener('resize', fit);
      ro.disconnect();
    };
  }, [stickyHeader, wrapperRef, below]);
  return fitHeight;
}
