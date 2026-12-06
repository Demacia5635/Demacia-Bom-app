/**
 * A column's ▾ menu, like Excel's AutoFilter: Sort A→Z, Sort Z→A, Clear
 * sort, and a value filter (a search box, Select all, one tick per value,
 * "(Blanks)" for empty cells). OK applies the ticked values; Clear filter
 * removes this column's filter.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import type { SortDirection } from "../Table";
import { strings } from "../table.strings";
import { isolate } from "../../i18n/language";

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
  /** How a value is shown (the column's `display`); filtering still uses the value. */
  display?: (value: string) => string;
  onSort: (direction: SortDirection | null) => void;
  onFilter: (allowed: Set<string> | null) => void;
  onClose: () => void;
}

export default function HeaderMenu({ x, y, label, values, allowed, sortDirection, numeric, display, onSort, onFilter, onClose }: Props) {
  const t = strings.useT();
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
    const shownAs = (v: string) => (display ? display(v) : v).toLowerCase();
    return q ? values.filter((v) => v !== BLANK && (v.toLowerCase().includes(q) || shownAs(v).includes(q))) : values;
  }, [values, search, display]);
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
  const az = numeric ? [t("sortSmallest"), t("sortLargest")] : [t("sortAZ"), t("sortZA")];

  return (
    <div ref={ref} className="table-header-menu" role="dialog" aria-label={t("sortFilterDialog", { label: isolate(label) })} style={{ left, top: y }} onMouseDown={(e) => e.stopPropagation()}>
      <button type="button" className={sortDirection === "asc" ? "on" : ""} onClick={() => { onSort("asc"); onClose(); }}>{az[0]}</button>
      <button type="button" className={sortDirection === "desc" ? "on" : ""} onClick={() => { onSort("desc"); onClose(); }}>{az[1]}</button>
      <button type="button" disabled={!sortDirection} onClick={() => { onSort(null); onClose(); }}>{t("clearSort")}</button>
      <div className="thm-sep" />
      <button type="button" disabled={!allowed} onClick={() => { onFilter(null); onClose(); }}>{t("clearFilterFrom", { label: isolate(label) })}</button>
      <input className="thm-search" placeholder={t("search")} value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") apply(); }} />
      <div className="thm-list" role="group" aria-label={t("values")}>
        <label className="thm-all"><input type="checkbox" checked={allTicked} onChange={toggleAll} /> {search.trim() ? t("selectAllResults") : t("selectAllValues")}</label>
        {shown.map((v) => (
          <label key={v}><input type="checkbox" checked={ticked.has(v)} onChange={() => toggle(v)} /> {v === BLANK ? t("blanks") : <bdi>{display ? display(v) : v}</bdi>}</label>
        ))}
        {shown.length === 0 && <div className="thm-none">{t("noMatches")}</div>}
      </div>
      <div className="thm-actions">
        <button type="button" className="primary" onClick={apply} disabled={ticked.size === 0 && !search.trim()}>{t("ok")}</button>
        <button type="button" onClick={onClose}>{t("cancel")}</button>
      </div>
    </div>
  );
}
