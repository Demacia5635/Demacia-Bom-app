import { useEffect, useLayoutEffect, useRef } from "react";
import { needsSize, readPartSize, SIZE_CONCURRENCY } from "../load/partSize";
import { createLimiter, type Limiter } from "../load/requestPool";
import type AssemblyBomRow from "../models/assemblyBomRow";

/**
 * While "Show size" is on, reads the size of every made part that has none
 * yet, at most SIZE_CONCURRENCY at a time. Results are put into the rows
 * shown at that moment (by row ID), a few at a time. A failed read leaves ""
 * (blank cell); Publish BOM tries again and never saves "".
 */
export function usePartSizes({
  showSize,
  rows,
  loading,
  publishing,
  saveRows,
  currentRows,
}: {
  showSize: boolean;
  rows: AssemblyBomRow[];
  loading: boolean;
  publishing: boolean;
  saveRows: (rows: AssemblyBomRow[]) => void;
  /** The rows on screen now (a stable getter). */
  currentRows: () => AssemblyBomRow[];
}): void {
const sizeLimitRef = useRef<Limiter | null>(null);
const sizeRequestedRef = useRef(new Set<string>());
/** A load or publish replaces the rows: sizes arriving then are dropped (and read again after). */
const sizeBusyRef = useRef(false);
useLayoutEffect(() => {
  sizeBusyRef.current = loading || publishing;
});
/** Bumped when "Show size" is unticked or the panel closes: reads from before are dropped. */
const sizeRunRef = useRef(0);
useEffect(() => {
  if (!showSize) return;
  const requested = sizeRequestedRef.current;
  return () => {
    sizeRunRef.current += 1;
    requested.clear();
  };
}, [showSize]);
useEffect(() => {
  if (!showSize || loading || publishing) return;
  const limit = (sizeLimitRef.current ??= createLimiter(SIZE_CONCURRENCY));
  const requested = sizeRequestedRef.current;
  const run = sizeRunRef.current;
  const cancelled = () => sizeRunRef.current !== run;
  const pending = new Map<string, string>();
  let flushTimer: ReturnType<typeof setTimeout> | undefined;
  const flush = () => {
    flushTimer = undefined;
    if (pending.size === 0 || sizeBusyRef.current || cancelled()) return pending.clear();
    const done = new Map(pending);
    pending.clear();
    saveRows(currentRows().map((r) => (done.has(r.id) && r.size === undefined ? { ...r, size: done.get(r.id)! } : r)));
  };
  for (const row of rows) {
    if (!needsSize(row) || row.size !== undefined) continue;
    const requestKey = `${row.id}|${row.configuration ?? ""}`;
    if (requested.has(requestKey)) continue;
    requested.add(requestKey);
    limit(() => readPartSize(row, cancelled))
      .catch(() => "")
      .then((size) => {
        if (cancelled()) return; // unticked or closed meanwhile
        requested.delete(requestKey);
        pending.set(row.id, size);
        flushTimer ??= setTimeout(flush, 300);
      });
  }
}, [showSize, rows, loading, publishing, saveRows, currentRows]);
}
