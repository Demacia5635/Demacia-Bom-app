/**
 * Undo / redo for edits made in a Table (Ctrl+Z / Ctrl+Y), before they're
 * saved. Each step is one user action (a typed value, a paste, a fill, a
 * Delete) as the cells it changed, with the value before and after, so an
 * undo puts back only those cells and leaves anything changed elsewhere
 * (a refresh, another field) as it is.
 */
import type { CellValue } from "../Table";

export interface CellChange {
  rowId: string;
  key: string;
  value: CellValue;
}

export interface HistoryStep {
  before: CellChange[];
  after: CellChange[];
}

export interface EditHistory {
  past: HistoryStep[];
  future: HistoryStep[];
}

const LIMIT = 100;

export const emptyHistory = (): EditHistory => ({ past: [], future: [] });

/** A new step: it can be undone, and anything undone before it can't be redone anymore. */
export function record(h: EditHistory, step: HistoryStep): EditHistory {
  if (step.after.length === 0) return h;
  return { past: [...h.past, step].slice(-LIMIT), future: [] };
}

/** The step to undo (its `before` values are written back), and the history after it. */
export function undo(h: EditHistory): { history: EditHistory; apply: CellChange[] } | null {
  const step = h.past[h.past.length - 1];
  if (!step) return null;
  return { history: { past: h.past.slice(0, -1), future: [step, ...h.future] }, apply: step.before };
}

export function redo(h: EditHistory): { history: EditHistory; apply: CellChange[] } | null {
  const step = h.future[0];
  if (!step) return null;
  return { history: { past: [...h.past, step], future: h.future.slice(1) }, apply: step.after };
}
