/**
 * A column's ▾ menu, like Excel's AutoFilter: Sort A→Z, Sort Z→A, Clear
 * sort, and a value filter (a search box, Select all, one tick per value,
 * "(Blanks)" for empty cells). OK applies the ticked values; Clear filter
 * removes this column's filter.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { SortDirection } from "../Table";

export const BLANK = "\u0000blank";

interface Props {
  x: number;
  y: number;
  label: string;
  /** The column's distinct values as text (BLANK for empty), in order. */
  values: string[];
  /** The ticked values; null = no filter (everything shown). */
  allowed: ReadonlySet<string> | null;
  sortDirection: SortDirection | null;
  numeric: boolean;
  onSort: (direction: SortDirection | null) => void;
  onFilter: (allowed: Set<string> | null) => void;
  onClose: () => void;
}

export default function HeaderMenu({ x, y, label, values, allowed, sortDirection, numeric, onSort, onFilter, onClose }: Props) {
  const [search, setSearch] = useState("");
  const [ticked, setTicked] = useState<Set<string>>(() => new Set(allowed ?? values));
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDown = (e: PointerEvent) => { if (!ref.current?.contains(e.target as Node)) onClose(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); onClose(); } };
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    ref.current?.querySelector<HTMLElement>("button")?.focus();
    return () => { window.removeEventListener("pointerdown", onDown, true); window.removeEventListener("keydown", onKey, true); };
  }, [onClose]);

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? values.filter((v) => v !== BLANK && v.toLowerCase().includes(q)) : values;
  }, [values, search]);
  const allTicked = shown.length > 0 && shown.every((v) => ticked.has(v));

  const toggle = (v: string) => setTicked((s) => { const n = new Set(s); if (n.has(v)) n.delete(v); else n.add(v); return n; });
  const toggleAll = () => setTicked((s) => { const n = new Set(s); for (const v of shown) { if (allTicked) n.delete(v); else n.add(v); } return n; });

  const apply = () => {
    // Searching then OK keeps only the matches (as in Excel).
    const result = search.trim() ? new Set(shown.filter((v) => ticked.has(v))) : ticked;
    onFilter(result.size === values.length ? null : result);
    onClose();
  };

  // Keep the menu on the screen.
  const left = Math.max(8, Math.min(x, window.innerWidth - 268));
  const az = numeric ? ["Sort smallest to largest", "Sort largest to smallest"] : ["Sort A → Z", "Sort Z → A"];

  return (
    <div ref={ref} className="table-header-menu" role="dialog" aria-label={`${label}: sort and filter`} style={{ left, top: y }} onMouseDown={(e) => e.stopPropagation()}>
      <button type="button" className={sortDirection === "asc" ? "on" : ""} onClick={() => { onSort("asc"); onClose(); }}>{az[0]}</button>
      <button type="button" className={sortDirection === "desc" ? "on" : ""} onClick={() => { onSort("desc"); onClose(); }}>{az[1]}</button>
      <button type="button" disabled={!sortDirection} onClick={() => { onSort(null); onClose(); }}>Clear sort</button>
      <div className="thm-sep" />
      <button type="button" disabled={!allowed} onClick={() => { onFilter(null); onClose(); }}>Clear filter from “{label}”</button>
      <input className="thm-search" placeholder="Search" value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") apply(); }} />
      <div className="thm-list" role="group" aria-label="Values">
        <label className="thm-all"><input type="checkbox" checked={allTicked} onChange={toggleAll} /> (Select all{search.trim() ? " search results" : ""})</label>
        {shown.map((v) => (
          <label key={v}><input type="checkbox" checked={ticked.has(v)} onChange={() => toggle(v)} /> {v === BLANK ? "(Blanks)" : v}</label>
        ))}
        {shown.length === 0 && <div className="thm-none">No matches</div>}
      </div>
      <div className="thm-actions">
        <button type="button" className="primary" onClick={apply} disabled={ticked.size === 0 && !search.trim()}>OK</button>
        <button type="button" onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}
