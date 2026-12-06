/**
 * The editor of one Table cell, open only while the cell is being edited
 * (typing on it, F2, a double-click; Alt+Down on a list). Enter commits and
 * moves down (Shift: up), Tab right (Shift: left), Esc cancels. Started by
 * typing, the arrows also commit and move, as in Excel; started with F2 they
 * move the caret. Leaving it (a click elsewhere) commits.
 */
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { EditMove } from "./useGrid";
import { strings } from "../table.strings";

interface Props {
  kind: "text" | "number" | "select";
  initial: string;
  mode: "enter" | "edit";
  options?: string[];
  /** How a list choice is shown (the column's `display`); the value is what's saved. */
  optionLabel?: (value: string) => string;
  onText: (text: string) => void;
  onFinish: (commit: boolean, move?: EditMove) => void;
}

export default function CellEditor({ kind, initial, mode, options = [], optionLabel, onText, onFinish }: Props) {
  const t = strings.useT();
  const label = (o: string) => (optionLabel ? optionLabel(o) : o);
  const [text, setText] = useState(initial);
  const done = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const selectRef = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    if (kind === "select") {
      const el = selectRef.current;
      el?.focus({ preventScroll: true });
      try { el?.showPicker?.(); } catch { /* not allowed without a click: the list opens with Alt+Down / Space */ }
    } else {
      const el = inputRef.current;
      el?.focus({ preventScroll: true });
      if (el) el.setSelectionRange(el.value.length, el.value.length);
    }
  }, [kind]);

  const finish = (commit: boolean, move?: EditMove) => {
    if (done.current) return;
    done.current = true;
    onFinish(commit, move);
    // A refused value keeps the editor open: allow another try.
    queueMicrotask(() => { done.current = false; });
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement | HTMLSelectElement>) => {
    const stop = () => { e.preventDefault(); e.stopPropagation(); };
    // Ctrl+Shift+Enter belongs to the page (the panel's Publish BOM): the cell is
    // committed where it is and the key goes on to the page untouched.
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && e.shiftKey) { finish(true); }
    // Ctrl+Enter: the value goes into every selected cell (Excel), and the selection stays.
    else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { stop(); finish(true, { dRow: 0, dCol: 0, all: true }); }
    else if (e.key === "Enter") { stop(); finish(true, { dRow: e.shiftKey ? -1 : 1, dCol: 0 }); }
    else if (e.key === "Tab") { stop(); finish(true, { dRow: 0, dCol: e.shiftKey ? -1 : 1 }); }
    else if (e.key === "Escape") { stop(); finish(false); }
    else if (mode === "enter" && kind !== "select" && e.key.startsWith("Arrow")) {
      stop();
      const d = { ArrowUp: [-1, 0], ArrowDown: [1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1] }[e.key] as [number, number];
      finish(true, { dRow: d[0], dCol: d[1] });
    } else {
      e.stopPropagation(); // typing stays in the editor (page shortcuts don't fire)
    }
  };

  if (kind === "select") {
    return (
      <select
        ref={selectRef}
        className="cell-input cell-select cell-editor"
        dir="auto"
        value={text}
        // Choosing a value commits it, like picking from an Excel list.
        onChange={(e) => { setText(e.target.value); onText(e.target.value); finish(true); }}
        onKeyDown={onKeyDown}
        onBlur={() => finish(false)}
      >
        {!options.includes(text) && <option value={text} disabled>{text ? label(text) : t("selectPlaceholder")}</option>}
        {options.map((o) => <option key={o} value={o}>{label(o)}</option>)}
      </select>
    );
  }
  return (
    <input
      ref={inputRef}
      className={`cell-input cell-editor${kind === "number" ? " cell-number" : ""}`}
      type="text"
      // Its own direction from what's typed (Hebrew, or `90°, 1/8"`), numbers left to right.
      dir={kind === "number" ? "ltr" : "auto"}
      inputMode={kind === "number" ? "decimal" : undefined}
      value={text}
      onChange={(e) => { setText(e.target.value); onText(e.target.value); }}
      onKeyDown={onKeyDown}
      onBlur={() => finish(true)}
      spellCheck={false}
    />
  );
}
