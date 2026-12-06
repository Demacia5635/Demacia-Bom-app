/**
 * The panel's keyboard shortcuts: one list, used by the key handler, the
 * buttons' tooltips and the "?" help.
 */
import { tBom } from "../../i18n/texts/bomPage";

export const SHORTCUTS = {
  search: "Ctrl+F",
  // Ctrl+Enter is the table's, as in Excel: the value into every selected cell.
  publish: "Ctrl+Shift+Enter",
  refresh: "Alt+R",
  closeDialog: "Esc",
  help: "?",
  undo: "Ctrl+Z",
  redo: "Ctrl+Y",
} as const;

/** The toolbar's search box (focused by Ctrl+F). */
export const SEARCH_INPUT_ID = "bom-search-input";

/** One line of the "?" help: its text in the language picked when it's read. */
const line = (keys: string | (() => string), what: () => string): { keys: string; what: string } => ({
  get keys() {
    return typeof keys === "string" ? keys : keys();
  },
  get what() {
    return what();
  },
});

/** Shown in the "?" help, in this order (read when shown, so in the panel's language). */
export const SHORTCUT_HELP: { keys: string; what: string }[] = [
  line(SHORTCUTS.search, () => tBom("keySearch")),
  line(SHORTCUTS.refresh, () => tBom("keyRefresh")),
  line(SHORTCUTS.publish, () => tBom("keyPublish")),
  line(() => tBom("keysDrag"), () => tBom("keySelect")),
  line("Ctrl+C / Ctrl+V", () => tBom("keyCopyPaste")),
  line("Ctrl+D", () => tBom("keyFillDown")),
  line("Ctrl+Enter", () => tBom("keyFillAll")),
  line("Delete", () => tBom("keyClear")),
  line(SHORTCUTS.undo, () => tBom("keyUndo")),
  line(SHORTCUTS.redo, () => tBom("keyRedo")),
  line(SHORTCUTS.closeDialog, () => tBom("keyClose")),
  line(SHORTCUTS.help, () => tBom("keyHelp")),
];

/** True when the key goes to a text field (so "?" types a "?"). */
export function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  if (!el) return false;
  return el.isContentEditable || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || (el.tagName === "INPUT" && (el as HTMLInputElement).type !== "checkbox");
}
