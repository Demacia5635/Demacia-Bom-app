import { useEffect } from "react";
import { isTyping, SEARCH_INPUT_ID } from "./shortcuts";

/**
 * The page's keyboard shortcuts (shortcuts.ts): Ctrl+F search, Alt+R
 * refresh, Ctrl+Shift+Enter publish (Ctrl+Enter is the table's fill, as in
 * Excel), Ctrl+Z / Ctrl+Y undo and redo, ? help.
 * Off while `paused` (a dialog is open: it handles its own keys).
 * Moved out of BomPage.tsx unchanged.
 */
export function useBomShortcuts({
  paused,
  busy,
  hasRows,
  handleRefresh,
  openPublish,
  undo,
  redo,
  showShortcuts,
}: {
  paused: boolean;
  busy: boolean;
  hasRows: boolean;
  handleRefresh: () => void;
  openPublish: () => void;
  undo: () => void;
  redo: () => void;
  showShortcuts: () => void;
}): void {
useEffect(() => {
  const onKey = (e: KeyboardEvent) => {
    if (paused) return;
    const ctrl = e.ctrlKey || e.metaKey;
    if (ctrl && !e.altKey && e.key.toLowerCase() === "f") {
      const search = document.getElementById(SEARCH_INPUT_ID) as HTMLInputElement | null;
      if (!search) return;
      e.preventDefault();
      search.focus();
      search.select();
    } else if (e.altKey && !ctrl && (e.code === "KeyR" || e.key.toLowerCase() === "r")) {
      e.preventDefault();
      if (!busy) handleRefresh();
    } else if (ctrl && e.shiftKey && !e.altKey && e.key === "Enter") {
      e.preventDefault();
      if (!busy && hasRows) openPublish();
    } else if (ctrl && !e.altKey && !isTyping(e.target) && (e.key.toLowerCase() === "z" || e.key.toLowerCase() === "y")) {
      // In a cell's text box the browser's own undo applies instead.
      e.preventDefault();
      if (busy) return;
      if (e.key.toLowerCase() === "y" || e.shiftKey) redo();
      else undo();
    } else if (e.key === "?" && !ctrl && !e.altKey && !isTyping(e.target)) {
      e.preventDefault();
      showShortcuts();
    }
  };
  window.addEventListener("keydown", onKey);
  return () => window.removeEventListener("keydown", onKey);
}, [paused, busy, hasRows, handleRefresh, openPublish, undo, redo, showShortcuts]);
}
