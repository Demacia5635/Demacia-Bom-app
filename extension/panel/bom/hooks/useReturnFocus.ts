/**
 * Gives focus back, when a dialog closes, to where it was when the dialog
 * opened (the table's grid, mostly), without scrolling, so the keys work
 * again at once. Publish BOM goes from one dialog straight to the next
 * ("Checking Onshape" then the Publish dialog): a dialog opened from inside
 * another (or with nothing focused) gives focus back to where the first one
 * would have, so the chain ends where it started.
 */
import { useEffect, useState } from "react";

/** Where each open dialog gives focus back to, the newest last. */
const open: (HTMLElement | null)[] = [];

function startingPoint(): HTMLElement | null {
  const active = document.activeElement;
  const fromDialog = !(active instanceof HTMLElement) || active === document.body || !!active.closest('[aria-modal="true"]');
  return fromDialog ? open[open.length - 1] ?? null : active;
}

export function useReturnFocus(): void {
  // Read while rendering, before the dialog's autoFocus takes focus.
  const [target] = useState(startingPoint);
  useEffect(() => {
    open.push(target);
    return () => {
      open.splice(open.lastIndexOf(target), 1);
      requestAnimationFrame(() => {
        if (!target?.isConnected) return;
        const now = document.activeElement;
        // Left alone if focus has gone somewhere on purpose, or another dialog is open.
        if (now instanceof HTMLElement && now !== document.body && now.isConnected) return;
        if (document.querySelector('[aria-modal="true"]')) return;
        target.focus({ preventScroll: true });
      });
    };
  }, [target]);
}
