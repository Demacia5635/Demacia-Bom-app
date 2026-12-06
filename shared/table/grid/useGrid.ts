/**
 * The Table's Excel-like behaviour, in one place:
 *  - Selection: a click selects a cell (the active cell, outlined); drag or
 *    Shift+click selects a range, Ctrl+click adds another; a row number
 *    selects the row, a column title the column, Ctrl+A everything. Esc goes
 *    back to the active cell; a press outside the table (not on an element
 *    marked data-keep-cell-selection) clears it.
 *  - Moving: arrows, Tab / Shift+Tab, Enter / Shift+Enter, Ctrl+arrow to the
 *    edge, Home / End (Ctrl: first / last cell), PageUp / PageDown; Shift
 *    extends the range.
 *  - Editing: typing replaces the value; F2 or a double-click edits it in
 *    place (Alt+Down opens a list). Enter commits and moves down, Tab right,
 *    Esc cancels. Delete clears the selected cells.
 *  - Clipboard: Ctrl+C / Ctrl+X / Ctrl+V as tab-separated rows (Excel's
 *    format, both ways); one copied value fills the selection; a block that
 *    fits the selection a whole number of times repeats.
 *  - The fill handle (the selection's corner) copies it down or right;
 *    Ctrl+D fills down.
 *  - Ctrl+Z / Ctrl+Y undo and redo the table's edits (unless the host keeps
 *    its own history: `history` off).
 * A locked cell (col.isDisabled / isCellEditable) is like a locked Excel
 * cell: it can be selected and copied, never changed. Text that doesn't fit
 * the column (letters in a number cell, a value not in a list) is refused,
 * with a note on the cell.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type RefObject } from "react";
import type { CellValue, ColumnConfig, RowData } from "../Table";
import {
  cellsOf,
  cellText,
  clearedText,
  fillSourceOf,
  fillTarget,
  formatClipboardGrid,
  inAnyRange,
  inRange,
  parseClipboardGrid,
  rangeOf,
  selectionStats,
  valueFromText,
  type CellPos,
  type CellRange,
} from "../cellGrid";
import { emptyHistory, record, redo, undo, type CellChange, type EditHistory } from "./editHistory";
import { strings } from "../table.strings";

const { t } = strings;

export type { CellChange };

export interface GridSelectionInfo {
  /** The columns the selection touches, left to right. */
  columnKeys: string[];
  /** Every selected cell (a row id once per column, also when the row shows twice). */
  cells: { rowId: string; key: string }[];
}

/** Where the editor moves after committing; `all` (Ctrl+Enter) writes into every selected cell instead. */
export interface EditMove { dRow: number; dCol: number; all?: boolean }

export interface EditingCell extends CellPos {
  /** "enter": started by typing (arrows commit and move); "edit": F2 / double-click (arrows move the caret). */
  mode: "enter" | "edit";
  /** The text the editor starts with. */
  text: string;
}

interface Options<T extends RowData> {
  rows: T[];
  columns: ColumnConfig<T>[];
  data: T[];
  setData: (data: T[]) => void;
  wrapperRef: RefObject<HTMLDivElement | null>;
  onCellsChange?: (changes: CellChange[]) => void;
  isCellEditable?: (row: T, col: ColumnConfig<T>) => boolean;
  history: boolean;
  onSelectionChange?: (rows: T[], selection: GridSelectionInfo) => void;
  /** Shows a short note on a cell (a refused value, a locked cell). */
  onNote: (cell: CellPos, text: string) => void;
}

const valueOf = (row: RowData, key: string): unknown => (row as unknown as Record<string, unknown>)[key];
const same = (a: unknown, b: unknown) => String(a ?? "") === String(b ?? "");

/** A text field elsewhere on the page (its keys and clipboard are its own). */
function isField(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null;
  return !!el && (el.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName));
}

export function useGrid<T extends RowData>({ rows, columns, data, setData, wrapperRef, onCellsChange, isCellEditable, history: historyOn, onSelectionChange, onNote }: Options<T>) {
  const [ranges, setRanges] = useState<CellRange[]>([]);
  const [active, setActive] = useState<CellPos | null>(null);
  const [anchor, setAnchor] = useState<CellPos | null>(null);
  const [editing, setEditing] = useState<EditingCell | null>(null);
  const [fillPreview, setFillPreviewState] = useState<CellRange | null>(null);
  const fillPreviewRef = useRef<CellRange | null>(null);
  const setFillPreview = (r: CellRange | null) => { fillPreviewRef.current = r; setFillPreviewState(r); };
  const historyRef = useRef<EditHistory>(emptyHistory());
  /** The open editor's text as typed (a click on another cell commits it, as in Excel). */
  const editorText = useRef("");
  const drag = useRef<null | { kind: "cells" | "rows" | "cols" | "fill"; add: boolean; source?: CellRange }>(null);

  const lastRow = rows.length - 1;
  const lastCol = columns.length - 1;
  const clampPos = useCallback(
    (p: CellPos): CellPos => ({ row: Math.max(0, Math.min(lastRow, p.row)), col: Math.max(0, Math.min(lastCol, p.col)) }),
    [lastRow, lastCol]
  );

  // Rows or columns went away (filter, collapse): keep the selection inside the
  // table (adjusted while rendering, React's way to follow changed props).
  const [shape, setShape] = useState({ rows: rows.length, cols: columns.length });
  if (shape.rows !== rows.length || shape.cols !== columns.length) {
    setShape({ rows: rows.length, cols: columns.length });
    if (active && (rows.length === 0 || columns.length === 0)) {
      setRanges([]);
      setActive(null);
      setEditing(null);
    } else if (active && (active.row > lastRow || active.col > lastCol)) {
      const p = clampPos(active);
      setActive(p);
      setAnchor(p);
      setRanges([rangeOf(p, p)]);
    }
  }

  const canEdit = useCallback(
    (r: number, c: number) => {
      const row = rows[r];
      const col = columns[c];
      if (!row || !col) return false;
      if (col.type === "button" || col.type === "image") return false;
      if (col.isDisabled?.(row)) return false;
      if (isCellEditable && !isCellEditable(row, col)) return false;
      return true;
    },
    [rows, columns, isCellEditable]
  );

  // ---- writing values ----------------------------------------------------

  /** Writes changes (one user action): history, then the host. Unchanged cells are dropped. */
  const commitChanges = useCallback(
    (changes: CellChange[], fromHistory = false) => {
      const byKey = new Map<string, CellChange>();
      for (const ch of changes) byKey.set(`${ch.rowId}\u0000${ch.key}`, ch);
      const current = new Map(data.map((row) => [row.id, row]));
      const before: CellChange[] = [];
      const after: CellChange[] = [];
      for (const ch of byKey.values()) {
        const row = current.get(ch.rowId);
        if (!row) continue;
        const old = valueOf(row, ch.key) as CellValue;
        if (same(old, ch.value) && typeof old === typeof ch.value) continue;
        before.push({ rowId: ch.rowId, key: ch.key, value: old ?? "" });
        after.push(ch);
      }
      if (after.length === 0) return;
      if (historyOn && !fromHistory) historyRef.current = record(historyRef.current, { before, after });
      if (onCellsChange) {
        onCellsChange(after);
      } else {
        const updates = new Map<string, Record<string, CellValue>>();
        for (const ch of after) updates.set(ch.rowId, { ...(updates.get(ch.rowId) ?? {}), [ch.key]: ch.value });
        // Like an edit in one cell, every row with that id (each use of the item) changes.
        setData(data.map((row) => (updates.has(row.id) ? { ...row, ...updates.get(row.id) } : row)));
      }
    },
    [data, setData, onCellsChange, historyOn]
  );

  /** Texts for cells → changes; locked cells are skipped, refused texts reported. */
  const writeTexts = useCallback(
    (cells: { pos: CellPos; text: string | undefined }[]) => {
      const changes: CellChange[] = [];
      let refused: CellPos | null = null;
      let refusedCount = 0;
      let locked = 0;
      let tried = 0;
      for (const { pos, text } of cells) {
        if (text === undefined) continue;
        tried++;
        if (!canEdit(pos.row, pos.col)) { locked++; continue; }
        const row = rows[pos.row];
        const col = columns[pos.col];
        const value = valueFromText(col, text, row);
        if (value === undefined) {
          refused ??= pos;
          refusedCount++;
          continue;
        }
        changes.push({ rowId: row.id, key: col.key, value });
      }
      commitChanges(changes); // one undo step for the whole write
      const at = active ?? refused ?? cells[0]?.pos;
      if (tried > 1 && at) {
        // A bulk write (paste, fill, Ctrl+Enter, "Set … for N selected"): say what happened.
        const skipped = [locked && t("reasonLocked", { n: locked }), refusedCount && t(refusedCount === 1 ? "reasonNotInListOne" : "reasonNotInListMany", { n: refusedCount })].filter(Boolean).join(", ");
        const set = tried - locked - refusedCount; // cells that now hold the value (some may have had it already)
        onNote(at, skipped ? t("noteSetSkipped", { set, skipped: locked + refusedCount, reasons: skipped }) : t("noteSet", { set }));
      } else if (refused) {
        onNote(refused, t("noteRefused"));
      }
      return { set: tried - locked - refusedCount, locked, refused: refusedCount };
    },
    [rows, columns, canEdit, commitChanges, onNote, active]
  );

  /** The editor's text, committed into one cell. False: refused (the editor stays open). */
  const commitEdit = useCallback(
    (pos: CellPos, text: string): boolean => {
      const row = rows[pos.row];
      const col = columns[pos.col];
      if (!row || !col || !canEdit(pos.row, pos.col)) return true;
      const value = valueFromText(col, text, row);
      if (value === undefined) {
        onNote(pos, col.type === "number" ? (col.key === "quantity" || col.key === "revision" ? t("wholeNumber") : t("number")) : t("chooseFromList"));
        return false;
      }
      commitChanges([{ rowId: row.id, key: col.key, value }]);
      return true;
    },
    [rows, columns, canEdit, commitChanges, onNote]
  );

  const runHistory = useCallback(
    (which: "undo" | "redo") => {
      const result = which === "undo" ? undo(historyRef.current) : redo(historyRef.current);
      if (!result) return;
      historyRef.current = result.history;
      commitChanges(result.apply, true);
    },
    [commitChanges]
  );

  // ---- selection ---------------------------------------------------------

  const focusGrid = useCallback(() => wrapperRef.current?.focus({ preventScroll: true }), [wrapperRef]);

  const scrollToCell = useCallback(
    (p: CellPos) => {
      // Keeps the cell inside the visible band: right of the row numbers and
      // frozen columns, under the sticky header, inside the box. Scrolls the
      // table's own box only (scrollIntoView would move the page too), and a
      // second call changes nothing. Runs only when the active cell moves.
      const wrapper = wrapperRef.current;
      const el = wrapper?.querySelector<HTMLElement>(`td[data-r="${p.row}"][data-c="${p.col}"]`);
      if (!wrapper || !el) return;
      const box = wrapper.getBoundingClientRect();
      // On-screen px per scroll px (1 unless the page is CSS-zoomed).
      const scale = wrapper.offsetWidth ? box.width / wrapper.offsetWidth : 1;
      const inner = {
        left: box.left + wrapper.clientLeft * scale,
        top: box.top + wrapper.clientTop * scale,
        right: box.left + (wrapper.clientLeft + wrapper.clientWidth) * scale,
        bottom: box.top + (wrapper.clientTop + wrapper.clientHeight) * scale,
      };
      const cell = el.getBoundingClientRect();
      const header = wrapper.querySelector("thead")?.getBoundingClientRect();
      const top = header ? Math.max(inner.top, header.bottom) : inner.top;
      let dy = 0;
      if (cell.top < top - 0.5) dy = cell.top - top;
      else if (cell.bottom > inner.bottom + 0.5) dy = Math.min(cell.bottom - inner.bottom, cell.top - top);
      let dx = 0;
      if (!el.classList.contains("cell-frozen")) {
        let left = inner.left;
        wrapper.querySelectorAll<HTMLElement>("thead tr:first-child > th.cell-frozen, thead tr:first-child > th.row-num").forEach((th) => {
          left = Math.max(left, th.getBoundingClientRect().right);
        });
        if (cell.left < left - 0.5) dx = cell.left - left;
        // Too wide for the band: line its left edge up with the band's.
        else if (cell.right > inner.right + 0.5) dx = Math.min(cell.right - inner.right, cell.left - left);
      }
      if (dy) wrapper.scrollTop += dy / scale;
      if (dx) wrapper.scrollLeft += dx / scale;
    },
    [wrapperRef]
  );

  /** Selects one cell (it becomes the active cell and the range's start). */
  const selectCell = useCallback(
    (p: CellPos, opts: { extend?: boolean; add?: boolean; scroll?: boolean } = {}) => {
      const pos = clampPos(p);
      if (opts.extend && anchor) {
        setRanges((rs) => [...rs.slice(0, -1), rangeOf(anchor, pos)]);
        setActive((a) => a ?? anchor);
      } else if (opts.add) {
        setRanges((rs) => [...rs, rangeOf(pos, pos)]);
        setActive(pos);
        setAnchor(pos);
      } else {
        setRanges([rangeOf(pos, pos)]);
        setActive(pos);
        setAnchor(pos);
      }
      if (opts.scroll) requestAnimationFrame(() => scrollToCell(pos));
    },
    [anchor, clampPos, scrollToCell]
  );

  /** The cell at the moving end of the current range (Shift+arrows move it). */
  const rangeEnd = useCallback((): CellPos | null => {
    const r = ranges[ranges.length - 1];
    if (!r || !anchor) return active;
    return { row: anchor.row === r.top ? r.bottom : r.top, col: anchor.col === r.left ? r.right : r.left };
  }, [ranges, anchor, active]);

  const selectAll = useCallback(() => {
    if (rows.length === 0 || columns.length === 0) return;
    setRanges([{ top: 0, left: 0, bottom: lastRow, right: lastCol }]);
    setActive((a) => a ?? { row: 0, col: 0 });
    setAnchor({ row: 0, col: 0 });
  }, [rows.length, columns.length, lastRow, lastCol]);

  const clearSelection = useCallback(() => {
    setRanges([]);
    setActive(null);
    setAnchor(null);
    setEditing(null);
  }, []);

  // ---- mouse ---------------------------------------------------------------

  const onCellMouseDown = useCallback(
    (e: ReactMouseEvent, row: number, col: number) => {
      // Right-click, like Excel: inside the selection it stays (the menu acts on
      // all of it); elsewhere that cell is selected first.
      if (e.button === 2) {
        if (!editing && !inAnyRange(ranges, row, col)) selectCell({ row, col });
        return;
      }
      if (e.button !== 0) return;
      const target = e.target as HTMLElement;
      // Buttons, ticks, the tree arrow and the open editor do their own thing.
      if (target.closest("button, input, select, a, .fill-handle")) {
        if (!target.closest(".cell-editor")) selectCell({ row, col });
        return;
      }
      e.preventDefault(); // no text selection while dragging across cells
      if (editing) {
        if (editing.row === row && editing.col === col) return;
        if (!commitEdit({ row: editing.row, col: editing.col }, editorText.current)) return; // refused: stay
        setEditing(null);
      }
      focusGrid();
      const add = e.ctrlKey || e.metaKey;
      selectCell({ row, col }, { extend: e.shiftKey, add: add && !e.shiftKey });
      drag.current = { kind: "cells", add };
    },
    [selectCell, focusGrid, editing, commitEdit, ranges]
  );

  const onCellMouseEnter = useCallback(
    (row: number, col: number) => {
      const d = drag.current;
      if (!d) return;
      if (d.kind === "fill" && d.source) {
        const t = fillTarget(d.source, { row, col });
        setFillPreview(t ? t.range : null);
        return;
      }
      if (!anchor) return;
      const end =
        d.kind === "rows" ? { row, col: lastCol } : d.kind === "cols" ? { row: lastRow, col } : { row, col };
      const start = d.kind === "rows" ? { row: anchor.row, col: 0 } : d.kind === "cols" ? { row: 0, col: anchor.col } : anchor;
      setRanges((rs) => [...rs.slice(0, -1), rangeOf(start, end)]);
    },
    [anchor, lastRow, lastCol]
  );

  /** A row number: the whole row (Shift: rows from the anchor, Ctrl: add). */
  const onRowHeaderMouseDown = useCallback(
    (e: ReactMouseEvent, row: number) => {
      if (e.button !== 0 || columns.length === 0) return;
      e.preventDefault();
      focusGrid();
      setEditing(null);
      const add = e.ctrlKey || e.metaKey;
      if (e.shiftKey && anchor) {
        setRanges((rs) => [...rs.slice(0, -1), { top: Math.min(anchor.row, row), bottom: Math.max(anchor.row, row), left: 0, right: lastCol }]);
      } else {
        const r = { top: row, bottom: row, left: 0, right: lastCol };
        setRanges((rs) => (add ? [...rs, r] : [r]));
        setActive({ row, col: 0 });
        setAnchor({ row, col: 0 });
      }
      drag.current = { kind: "rows", add };
    },
    [columns.length, lastCol, anchor, focusGrid]
  );

  /** A column title: the whole column (Shift: columns from the anchor, Ctrl: add). */
  const selectColumn = useCallback(
    (e: ReactMouseEvent, col: number) => {
      if (rows.length === 0) return;
      focusGrid();
      setEditing(null);
      const add = e.ctrlKey || e.metaKey;
      if (e.shiftKey && anchor) {
        setRanges((rs) => [...rs.slice(0, -1), { top: 0, bottom: lastRow, left: Math.min(anchor.col, col), right: Math.max(anchor.col, col) }]);
      } else {
        const r = { top: 0, bottom: lastRow, left: col, right: col };
        setRanges((rs) => (add ? [...rs, r] : [r]));
        setActive({ row: 0, col });
        setAnchor({ row: 0, col });
      }
    },
    [rows.length, lastRow, anchor, focusGrid]
  );

  const onFillHandleMouseDown = useCallback(
    (e: ReactMouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const source = ranges[ranges.length - 1];
      if (!source) return;
      drag.current = { kind: "fill", add: false, source };
    },
    [ranges]
  );

  useEffect(() => {
    const onUp = () => {
      const d = drag.current;
      drag.current = null;
      if (d?.kind !== "fill" || !d.source) return;
      const preview = fillPreviewRef.current;
      setFillPreview(null);
      if (!preview) return;
      const src = d.source;
      const t = fillTarget(src, { row: preview.bottom, col: preview.right });
      if (!t) return;
      writeTexts(
        cellsOf([t.range]).map((pos) => {
          const from = fillSourceOf(src, t.down, pos);
          const row = rows[from.row];
          const col = columns[from.col];
          return { pos, text: row && col && col.type !== "button" && col.type !== "image" ? cellText(col, valueOf(row, col.key)) : undefined };
        })
      );
      setRanges((rs) => [...rs.slice(0, -1), { top: src.top, left: src.left, bottom: Math.max(src.bottom, t.range.bottom), right: Math.max(src.right, t.range.right) }]);
    };
    window.addEventListener("mouseup", onUp);
    return () => window.removeEventListener("mouseup", onUp);
  }, [rows, columns, writeTexts]);

  // A press outside the table clears the selection (a bar that edits it keeps it).
  useEffect(() => {
    if (!active) return;
    const onDown = (e: PointerEvent) => {
      const target = e.target as Element | null;
      if (wrapperRef.current?.contains(target) || target?.closest?.("[data-keep-cell-selection], .context-menu, .table-header-menu, .table-statusbar")) return;
      clearSelection();
    };
    window.addEventListener("pointerdown", onDown, true);
    return () => window.removeEventListener("pointerdown", onDown, true);
  }, [active, wrapperRef, clearSelection]);

  // ---- editing -------------------------------------------------------------

  const startEditing = useCallback(
    (pos: CellPos, mode: "enter" | "edit", text?: string) => {
      if (!canEdit(pos.row, pos.col)) {
        const col = columns[pos.col];
        if (col && col.type !== "button" && col.type !== "image") onNote(pos, t("cantChange"));
        return;
      }
      const col = columns[pos.col];
      const row = rows[pos.row];
      if (col.type === "boolean") {
        commitChanges([{ rowId: row.id, key: col.key, value: !valueOf(row, col.key) }]);
        return;
      }
      // Editing the active cell keeps the selection (Ctrl+Enter then fills all of it); another cell is selected first.
      if (!active || active.row !== pos.row || active.col !== pos.col) selectCell(pos);
      const start = text ?? cellText(col, valueOf(row, col.key));
      editorText.current = start;
      setEditing({ ...pos, mode, text: start });
    },
    [canEdit, columns, rows, commitChanges, onNote, selectCell, active]
  );

  /** Writes one text into every selected cell (or the active one): Ctrl+Enter. */
  const fillSelectionWith = useCallback(
    (text: string) => {
      const cells = cellsOf(ranges).filter((p) => rows[p.row] && columns[p.col]);
      if (cells.length === 0 && active) cells.push(active);
      return writeTexts(cells.map((pos) => ({ pos, text })));
    },
    [ranges, rows, columns, active, writeTexts]
  );

  /**
   * Sets one column to a value on every selected row ("Set Status for N
   * selected"): checked per row, locked cells skipped, one undo step.
   */
  const setColumnOnSelection = useCallback(
    (key: string, text: string) => {
      const col = columns.findIndex((c) => c.key === key);
      if (col < 0) return { set: 0, locked: 0, refused: 0 };
      const rowIdx = [...new Set(cellsOf(ranges).map((p) => p.row))].filter((r) => rows[r]);
      if (rowIdx.length === 0 && active) rowIdx.push(active.row);
      return writeTexts(rowIdx.map((row) => ({ pos: { row, col }, text })));
    },
    [columns, ranges, rows, active, writeTexts]
  );

  /** The editor closed: `move` is where the active cell goes (Enter: down, Tab: right...). */
  const finishEditing = useCallback(
    (commit: boolean, move?: EditMove) => {
      if (!editing) return;
      const pos = { row: editing.row, col: editing.col };
      if (commit && move?.all) {
        // Ctrl+Enter, like Excel: the typed value goes into every selected cell.
        const text = editorText.current;
        setEditing(null);
        focusGrid();
        fillSelectionWith(text);
        return;
      }
      if (commit && !commitEdit(pos, editorText.current)) return; // refused: keep editing
      setEditing(null);
      focusGrid();
      if (move) selectCell({ row: pos.row + move.dRow, col: pos.col + move.dCol }, { scroll: true });
    },
    [editing, commitEdit, focusGrid, selectCell, fillSelectionWith]
  );

  // ---- keyboard ------------------------------------------------------------

  const pageRows = () => {
    const wrapper = wrapperRef.current;
    const rowEl = wrapper?.querySelector<HTMLElement>("tbody tr");
    return Math.max(1, Math.floor((wrapper?.clientHeight ?? 400) / (rowEl?.offsetHeight || 44)) - 1);
  };

  const onGridKeyDown = useCallback(
    (e: ReactKeyboardEvent) => {
      if (editing || isField(e.target)) return; // the editor (or a field) has the keys
      // A dialog over the page (Part Portal…) has the keys, even if focus stayed here.
      if (document.querySelector('[aria-modal="true"]')) return;
      const ctrl = e.ctrlKey || e.metaKey;
      const key = e.key;
      // Ctrl+Shift+Enter belongs to the page (the panel's Publish BOM): passed on untouched.
      if (ctrl && e.shiftKey && key === "Enter") return;
      const consume = () => {
        e.preventDefault();
        e.stopPropagation();
      };

      if (ctrl && key.toLowerCase() === "a") { consume(); selectAll(); return; }
      if (historyOn && ctrl && !e.altKey && (key.toLowerCase() === "z" || key.toLowerCase() === "y")) {
        consume();
        runHistory(key.toLowerCase() === "y" || e.shiftKey ? "redo" : "undo");
        return;
      }
      if (ctrl && key === "Enter" && active) {
        // Ctrl+Enter on a selection: the active cell's value into every selected cell.
        consume();
        const row = rows[active.row];
        const col = columns[active.col];
        if (row && col) fillSelectionWith(cellText(col, valueOf(row, col.key)));
        return;
      }
      if (!active) {
        if (rows.length && columns.length && (key.startsWith("Arrow") || key === "Tab" || key === "Enter")) { consume(); selectCell({ row: 0, col: 0 }, { scroll: true }); }
        return;
      }
      const end = rangeEnd() ?? active;
      const move = (to: CellPos) => {
        consume();
        if (e.shiftKey) {
          const p = clampPos(to);
          setRanges((rs) => [...rs.slice(0, -1), rangeOf(anchor ?? active, p)]);
          requestAnimationFrame(() => scrollToCell(p));
        } else {
          selectCell(to, { scroll: true });
        }
      };
      const from = e.shiftKey ? end : active;

      switch (key) {
        case "ArrowUp": return move({ row: ctrl ? 0 : from.row - 1, col: from.col });
        case "ArrowDown":
          if (e.altKey && columns[active.col]?.type === "select") { consume(); startEditing(active, "edit"); return; }
          return move({ row: ctrl ? lastRow : from.row + 1, col: from.col });
        case "ArrowLeft": return move({ row: from.row, col: ctrl ? 0 : from.col - 1 });
        case "ArrowRight": return move({ row: from.row, col: ctrl ? lastCol : from.col + 1 });
        case "Home": return move(ctrl ? { row: 0, col: 0 } : { row: from.row, col: 0 });
        case "End": return move(ctrl ? { row: lastRow, col: lastCol } : { row: from.row, col: lastCol });
        case "PageUp": return move({ row: from.row - pageRows(), col: from.col });
        case "PageDown": return move({ row: from.row + pageRows(), col: from.col });
        case "Tab": {
          consume();
          const back = e.shiftKey;
          let { row, col } = active;
          col += back ? -1 : 1;
          if (col > lastCol) { col = 0; row = Math.min(lastRow, row + 1); }
          if (col < 0) { col = lastCol; row = Math.max(0, row - 1); }
          selectCell({ row, col }, { scroll: true });
          return;
        }
        case "Enter":
          consume();
          selectCell({ row: active.row + (e.shiftKey ? -1 : 1), col: active.col }, { scroll: true });
          return;
        case "F2": consume(); startEditing(active, "edit"); return;
        case "Escape":
          if (ranges.length > 1 || (ranges[0] && (ranges[0].top !== ranges[0].bottom || ranges[0].left !== ranges[0].right))) { consume(); selectCell(active); }
          return;
        case "Delete":
        case "Backspace": {
          consume();
          writeTexts(cellsOf(ranges).map((pos) => ({ pos, text: columns[pos.col] ? clearedText(columns[pos.col]) : undefined })));
          return;
        }
        case " ":
          if (columns[active.col]?.type === "boolean") { consume(); startEditing(active, "edit"); return; }
          break;
      }

      if (ctrl && key.toLowerCase() === "d" && !e.altKey) {
        // Fill down (Chrome's Ctrl+D would bookmark the page).
        consume();
        const r = ranges[ranges.length - 1];
        if (!r) return;
        const sourceRow = r.bottom > r.top ? r.top : r.top - 1;
        if (sourceRow < 0) return;
        const target = r.bottom > r.top ? { ...r, top: r.top + 1 } : r;
        writeTexts(cellsOf([target]).map((pos) => {
          const col = columns[pos.col];
          const row = rows[sourceRow];
          return { pos, text: row && col ? cellText(col, valueOf(row, col.key)) : undefined };
        }));
        return;
      }

      // A character starts editing and replaces the value (as in Excel).
      if (key.length === 1 && !ctrl && !e.altKey) {
        consume();
        const col = columns[active.col];
        if (col?.type === "select" || col?.type === "boolean") { startEditing(active, "edit"); return; }
        startEditing(active, "enter", key);
      }
    },
    [editing, active, anchor, ranges, rows, columns, lastRow, lastCol, historyOn, selectAll, runHistory, rangeEnd, clampPos, selectCell, scrollToCell, startEditing, writeTexts, fillSelectionWith] // eslint-disable-line react-hooks/exhaustive-deps
  );

  // ---- clipboard (while the grid has the focus) ---------------------------

  useEffect(() => {
    const inGrid = (e: Event) => !!wrapperRef.current && wrapperRef.current.contains(document.activeElement) && !isField(e.target) && !editing;
    const copyText = () => {
      const r = ranges[ranges.length - 1];
      if (!r) return null;
      const grid: string[][] = [];
      for (let ri = r.top; ri <= r.bottom; ri++) {
        const row = rows[ri];
        const cells: string[] = [];
        for (let ci = r.left; ci <= r.right; ci++) {
          const col = columns[ci];
          cells.push(row && col && col.type !== "button" && col.type !== "image" ? cellText(col, valueOf(row, col.key)) : "");
        }
        grid.push(cells);
      }
      return formatClipboardGrid(grid);
    };
    const onCopy = (e: ClipboardEvent) => {
      if (!inGrid(e) || !active) return;
      const text = copyText();
      if (text === null) return;
      e.clipboardData?.setData("text/plain", text);
      e.preventDefault();
    };
    const onCut = (e: ClipboardEvent) => {
      if (!inGrid(e) || !active) return;
      onCopy(e);
      const r = ranges[ranges.length - 1];
      if (r) writeTexts(cellsOf([r]).map((pos) => ({ pos, text: columns[pos.col] ? clearedText(columns[pos.col]) : undefined })));
    };
    const onPaste = (e: ClipboardEvent) => {
      if (!inGrid(e) || !active) return;
      const grid = parseClipboardGrid(e.clipboardData?.getData("text/plain") ?? "");
      e.preventDefault();
      const r = ranges[ranges.length - 1] ?? rangeOf(active, active);
      const h = grid.length;
      const w = Math.max(...grid.map((g) => g.length));
      const rh = r.bottom - r.top + 1;
      const rw = r.right - r.left + 1;
      if (h === 1 && w === 1) {
        // One value fills every selected cell.
        writeTexts(cellsOf(ranges).map((pos) => ({ pos, text: grid[0][0] })));
        return;
      }
      // A block repeats when the selection fits it a whole number of times, else pastes once from the corner.
      const tile = rh % h === 0 && rw % w === 0 && (rh > h || rw > w);
      const target: CellRange = tile ? r : { top: r.top, left: r.left, bottom: Math.min(lastRow, r.top + h - 1), right: Math.min(lastCol, r.left + w - 1) };
      writeTexts(cellsOf([target]).map((pos) => ({ pos, text: grid[(pos.row - r.top) % h]?.[(pos.col - r.left) % w] })));
      setRanges((rs) => [...rs.slice(0, -1), target]);
    };
    document.addEventListener("copy", onCopy);
    document.addEventListener("cut", onCut);
    document.addEventListener("paste", onPaste);
    return () => {
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("cut", onCut);
      document.removeEventListener("paste", onPaste);
    };
  }, [wrapperRef, editing, active, ranges, rows, columns, lastRow, lastCol, writeTexts]);

  // ---- what the page and the status bar see --------------------------------

  const selectedCells = useMemo(() => cellsOf(ranges).filter((p) => rows[p.row] && columns[p.col]), [ranges, rows, columns]);

  const stats = useMemo(
    () =>
      selectionStats(
        selectedCells.map((p) => {
          const col = columns[p.col];
          return { value: col.type === "button" || col.type === "image" ? "" : valueOf(rows[p.row], col.key), numeric: col.type === "number" };
        })
      ),
    [selectedCells, rows, columns]
  );

  useEffect(() => {
    if (!onSelectionChange) return;
    const seenRows = new Set<string>();
    const outRows: T[] = [];
    const seenCells = new Set<string>();
    const cells: { rowId: string; key: string }[] = [];
    const colIdx = new Set<number>();
    for (const p of selectedCells) {
      const row = rows[p.row];
      const col = columns[p.col];
      colIdx.add(p.col);
      if (!seenRows.has(row.id)) { seenRows.add(row.id); outRows.push(row); }
      const k = `${row.id}\u0000${col.key}`;
      if (!seenCells.has(k)) { seenCells.add(k); cells.push({ rowId: row.id, key: col.key }); }
    }
    onSelectionChange(outRows, { columnKeys: [...colIdx].sort((a, b) => a - b).map((i) => columns[i].key), cells });
  }, [selectedCells]); // eslint-disable-line react-hooks/exhaustive-deps

  const current = ranges[ranges.length - 1] ?? null;
  return {
    setColumnOnSelection,
    fillSelectionWith,
    active,
    editing,
    ranges,
    fillPreview,
    stats,
    selectedCount: selectedCells.length,
    /** The cell is in the selection (drawn only when it's more than the active cell). */
    isSelected: (r: number, c: number) => inAnyRange(ranges, r, c) && !(ranges.length === 1 && current && current.top === current.bottom && current.left === current.right),
    isActive: (r: number, c: number) => !!active && active.row === r && active.col === c,
    isFillPreview: (r: number, c: number) => !!fillPreview && inRange(fillPreview, r, c),
    /** The fill handle sits on this cell: the current range's bottom-right corner. */
    hasFillHandle: (r: number, c: number) => !editing && !!current && current.bottom === r && current.right === c && ranges.length === 1,
    /** The row's number is highlighted (a cell of it is selected). */
    rowInSelection: (r: number) => ranges.some((x) => r >= x.top && r <= x.bottom),
    colInSelection: (c: number) => ranges.some((x) => c >= x.left && c <= x.right),
    canEdit,
    selectAll,
    /** The editor reports its text here as it changes. */
    setEditorText: (text: string) => { editorText.current = text; },
    selectCell,
    startEditing,
    finishEditing,
    onCellMouseDown,
    onCellMouseEnter,
    onRowHeaderMouseDown,
    selectColumn,
    onFillHandleMouseDown,
    onGridKeyDown,
    commitChanges,
  };
}
