/**
 * Change Log (admin): every change to the data, by anyone (website, extension,
 * scripts), newest first, with each field's value before → after (server:
 * GET /api/admin/audit?grouped=1, admin-only). A publish from the extension
 * is one collapsible line.
 *
 * Route /changes - in the sidebar's ADMIN section only.
 */
import { useEffect, useMemo, useState } from "react";
import TeamAccountTag from "../../../components/TeamAccountTag";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronRight, Upload } from "lucide-react";
import { useThemeClasses } from "../../../hooks/useThemeClasses";
import { useThemeSync } from "../../../hooks/useThemeSync";
import { useDocumentTitle } from "../../../hooks/useDocumentTitle";
import ErrorBanner from "../../../components/ErrorBanner";
import { adminFetch } from "../../../auth/adminUnlock";
import { fetchBomsByIds, fetchPartsByIds } from "../../../../shared/util/api/records";
import { partDisplayName } from "../../../util/partDisplayName";
import { timeAgo } from "../../admin/activity/activityData";
import {
  ACTION_LABELS, appendGroups, COLLECTION_LABELS, describeChange, entriesOf, formatValue, idsInChange, recordPath, VIA_LABELS,
  type AuditEntry, type AuditGroup, type AuditReply,
} from "./changeLogData";

const PAGE = 100;

function exact(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleString("en-GB", { timeZone: "Asia/Jerusalem" });
}

export default function ChangeLogPage() {
  const theme = useThemeClasses();
  useDocumentTitle("Change Log");
  const [groups, setGroups] = useState<AuditGroup[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<unknown>(null);
  /** Server-side filters (each starts over from the newest). */
  const [who, setWho] = useState("");
  const [collection, setCollection] = useState("");
  const [record, setRecord] = useState<{ id: string; name: string } | null>(null);
  /** On what's loaded. */
  const [via, setVia] = useState("");
  const [names, setNames] = useState<Map<string, string>>(new Map());
  const [people, setPeople] = useState<string[]>([]);

  const query = (before?: string | null) => {
    const q = new URLSearchParams({ grouped: "1", limit: String(PAGE) });
    if (before) q.set("before", before);
    if (who) q.set("who", who);
    if (collection) q.set("collection", collection);
    if (record) q.set("recordId", record.id);
    return `/admin/audit?${q}`;
  };

  useEffect(() => {
    let cancelled = false;
    adminFetch<AuditReply>(query())
      .then((r) => {
        if (cancelled) return;
        setGroups(r.groups ?? []);
        setNext(r.next ?? null);
        setError(null);
      })
      .catch((err) => { if (!cancelled) setError(err); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => {
      cancelled = true;
    };
    // `query` reads these filters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [who, collection, record]);

  const entries = useMemo(() => entriesOf(groups), [groups]);

  // Everyone seen so far, for the person filter (kept when it narrows the list).
  useEffect(() => {
    setPeople((known) => [...new Set([...known, ...entries.map((e) => e.who).filter((w): w is string => !!w)])].sort());
  }, [entries]);

  // Names of the parts / sub-assemblies inside work-order lines and BOM lists.
  useEffect(() => {
    const wanted = [...new Set(entries.flatMap((e) => e.changes.flatMap(idsInChange)))].filter((id) => !names.has(id));
    if (wanted.length === 0) return;
    let cancelled = false;
    Promise.all([fetchPartsByIds(wanted).catch(() => new Map()), fetchBomsByIds(wanted).catch(() => new Map())]).then(([parts, boms]) => {
      if (cancelled) return;
      setNames((known) => {
        const merged = new Map(known);
        for (const id of wanted) {
          const rec = parts.get(id) ?? boms.get(id);
          merged.set(id, rec ? partDisplayName(rec, id) : id);
        }
        return merged;
      });
    });
    return () => {
      cancelled = true;
    };
  }, [entries, names]);

  const loadMore = async () => {
    if (!next) return;
    setLoadingMore(true);
    try {
      const r = await adminFetch<AuditReply>(query(next));
      setGroups((shown) => appendGroups(shown, r.groups ?? []));
      setNext(r.next ?? null);
    } catch (err) {
      setError(err);
    } finally {
      setLoadingMore(false);
    }
  };

  const restart = (apply: () => void) => {
    setLoading(true);
    apply();
  };

  const shown = useMemo(() => {
    if (!via) return groups;
    return groups
      .map((g): AuditGroup | null => {
        if (g.kind === "entry") return g.entry.via === via ? g : null;
        const keep = g.entries.filter((e) => e.via === via);
        return keep.length ? { ...g, entries: keep, count: keep.length } : null;
      })
      .filter((g): g is AuditGroup => !!g);
  }, [groups, via]);

  const select = `border rounded-lg px-3 py-2 text-sm ${theme.input}`;
  return (
    <div className={`min-h-screen p-4 sm:p-6 transition-colors duration-200 ${theme.page}`}>
      <div className="max-w-5xl mx-auto space-y-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Change Log</h1>
          <p className={`text-xs ${theme.textMuted}`}>
            Every change to the data, by anyone (website, extension, scripts), with each value before → after. A publish from the extension is one
            line; open it to see what it changed.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select value={who} onChange={(e) => restart(() => setWho(e.target.value))} className={select} aria-label="Person">
            <option value="">Everyone</option>
            {people.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
          <select value={collection} onChange={(e) => restart(() => setCollection(e.target.value))} className={select} aria-label="Kind">
            <option value="">Everything</option>
            {Object.entries(COLLECTION_LABELS).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>
          <select value={via} onChange={(e) => setVia(e.target.value)} className={select} aria-label="Made from">
            <option value="">From anywhere</option>
            {Object.entries(VIA_LABELS).map(([k, label]) => (
              <option key={k} value={k}>From the {label}</option>
            ))}
          </select>
          {record && (
            <button
              type="button"
              onClick={() => restart(() => setRecord(null))}
              className="rounded-full border border-blue-500/60 px-3 py-1 text-xs font-semibold text-blue-500 hover:bg-blue-500/10"
              title="Show every record again"
            >
              Only {record.name} ✕
            </button>
          )}
        </div>

        {error != null && <ErrorBanner title="Couldn't load the change log" className="p-3 rounded-lg text-sm" error={error} />}
        {loading && groups.length === 0 && <p className={`text-sm ${theme.textMuted}`}>Loading…</p>}
        {!loading && shown.length === 0 && <p className={`text-sm ${theme.textMuted}`}>No changes here.</p>}

        <ul className="space-y-2">
          {shown.map((g) =>
            g.kind === "entry" ? (
              <li key={g.entry.id}>
                <EntryCard entry={g.entry} names={names} onOnlyRecord={(r) => restart(() => setRecord(r))} />
              </li>
            ) : (
              <li key={`pub-${g.entries[0]?.id ?? g.from}`}>
                <PublishGroup group={g} names={names} onOnlyRecord={(r) => restart(() => setRecord(r))} />
              </li>
            )
          )}
        </ul>

        {next && (
          <div className="flex justify-center">
            <button
              type="button"
              onClick={() => void loadMore()}
              disabled={loadingMore}
              className={`px-4 py-2 rounded-lg border text-xs font-semibold hover:bg-zinc-500/10 disabled:opacity-50 ${theme.border}`}
            >
              {loadingMore ? "Loading…" : "Load more"}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

type OnlyRecord = (record: { id: string; name: string }) => void;

function PublishGroup({ group, names, onOnlyRecord }: { group: Extract<AuditGroup, { kind: "publish" }>; names: Map<string, string>; onOnlyRecord: OnlyRecord }) {
  const theme = useThemeClasses();
  const [open, setOpen] = useState(false);
  const range = (() => {
    const t = (iso: string) => new Date(iso).toLocaleTimeString("en-GB", { timeZone: "Asia/Jerusalem", hour: "2-digit", minute: "2-digit" });
    const a = t(group.from), b = t(group.to);
    return a === b ? a : `${a}–${b}`;
  })();
  return (
    <div className={`border rounded-xl ${theme.cardWithText}`}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="w-full flex items-center gap-2 px-4 py-3 text-start">
        {open ? <ChevronDown className="w-4 h-4 shrink-0" /> : <ChevronRight className="w-4 h-4 shrink-0" />}
        <Upload className="w-4 h-4 shrink-0 text-blue-500" aria-hidden="true" />
        <span className="text-sm min-w-0">
          <span className="font-semibold">{group.who || "Someone"}</span>
          <TeamAccountTag via={group.entries.find((e) => e.actedVia)?.actedVia} /> published from the extension ·{" "}
          {group.count} change{group.count === 1 ? "" : "s"}
        </span>
        <span className={`ms-auto shrink-0 text-xs ${theme.textMuted}`} title={exact(group.to)}>
          {timeAgo(group.to)} · {range}
        </span>
      </button>
      {open && (
        <ul className={`border-t px-3 py-2 space-y-2 ${theme.border}`}>
          {group.entries.map((e) => (
            <li key={e.id}>
              <EntryCard entry={e} names={names} onOnlyRecord={onOnlyRecord} nested />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * The "Only …" chip's name: a work order is named by its bare number ("1042",
 * #50), so the chip says "Work order 1042"; other records by their name.
 */
function onlyLabel(e: AuditEntry, recordName: string): string {
  return e.collection === "workOrder" && /^\d{1,9}$/.test(recordName) ? `Work order ${recordName}` : recordName;
}

function EntryCard({ entry: e, names, onOnlyRecord, nested = false }: { entry: AuditEntry; names: Map<string, string>; onOnlyRecord: OnlyRecord; nested?: boolean }) {
  const theme = useThemeClasses();
  const { isLight } = useThemeSync();
  const path = e.action === "delete" ? null : recordPath(e);
  const recordName = e.recordName || e.recordId || COLLECTION_LABELS[e.collection] || e.collection;
  const tone = e.action === "delete" ? "bg-red-500/15 text-red-500" : e.action === "create" ? "bg-green-500/15 text-green-500" : "bg-blue-500/15 text-blue-500";
  return (
    <div className={nested ? "rounded-lg bg-zinc-500/5 p-3" : `border rounded-xl p-3 sm:p-4 ${theme.cardWithText}`}>
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm">
        <span className="font-semibold">{e.who || "Someone"}</span>
        <TeamAccountTag via={e.actedVia} />
        {e.via && <span className="text-[10px] rounded border px-1.5 py-0.5 border-zinc-500/40">{VIA_LABELS[e.via] ?? e.via}</span>}
        <span className={`text-xs rounded px-1.5 py-0.5 font-semibold ${tone}`}>{ACTION_LABELS[e.action] ?? e.action}</span>
        <span className={`text-xs ${theme.textMuted}`}>{(COLLECTION_LABELS[e.collection] ?? e.collection).replace(/s$/, "").toLowerCase()}</span>
        {path ? (
          <Link to={path} className="font-medium text-blue-500 hover:underline break-words">{recordName}</Link>
        ) : (
          <span className="font-medium break-words">{recordName}</span>
        )}
        {e.recordId && (
          <button type="button" onClick={() => onOnlyRecord({ id: e.recordId!, name: onlyLabel(e, recordName) })} className={`text-[11px] hover:underline ${theme.textMuted}`} title="Show only this record's changes">
            only this
          </button>
        )}
        <span className={`ms-auto text-xs ${theme.textMuted}`} title={exact(e.at)}>{timeAgo(e.at)}</span>
      </div>

      {e.action === "delete" ? (
        <details className="mt-2 text-xs">
          <summary className={`cursor-pointer ${theme.textMuted}`}>show details</summary>
          <ul className="mt-1 space-y-0.5 break-words">
            {e.changes.map((c) => (
              <li key={c.field}>
                <span className={theme.textMuted}>{c.field}:</span> {formatValue(c.before)}
              </li>
            ))}
          </ul>
        </details>
      ) : (
        e.changes.length > 0 && (
          <ul className="mt-2 space-y-1 text-sm">
            {e.changes.map((c, i) => {
              const line = describeChange(c, names);
              return (
                <li key={`${c.field}-${i}`} className="flex flex-wrap gap-x-2 break-words">
                  <span className={`shrink-0 ${theme.textMuted}`}>{line.label}:</span>
                  {line.text !== undefined ? (
                    <span>{line.text}</span>
                  ) : (
                    <span className="min-w-0">
                      {e.action !== "create" && (
                        <>
                          <span className="line-through text-red-500/80">{line.before}</span>
                          <span className={theme.textMuted}> → </span>
                        </>
                      )}
                      <span className={isLight ? "text-green-700" : "text-green-400"}>{line.after}</span>
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )
      )}
    </div>
  );
}
