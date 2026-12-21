/**
 * Activity feed (admin): publishes, revisions, re-links, part type changes, deletes,
 * work-order changes, Drive sorts and cleanups, newest first, 100 at a time (server: GET
 * /api/admin/events, admin-only; about the last 5000 are kept). New events
 * appear every 30 seconds while the page is open.
 *
 * Route /activity - in the sidebar's ADMIN section only.
 */
import { useCallback, useEffect, useMemo, useState, type ComponentType } from "react";
import TeamAccountTag from "../../../components/TeamAccountTag";
import { Link } from "react-router-dom";
import {
  ClipboardList, FilePlus2, FileX2, FolderSync, GitCompareArrows, Layers, Link2, ListChecks, Lock, Merge, Sparkles, Tag, Trash2, Upload, type LucideProps,
} from "lucide-react";
import { useThemeClasses } from "../../../hooks/useThemeClasses";
import { useDocumentTitle } from "../../../hooks/useDocumentTitle";
import ErrorBanner from "../../../components/ErrorBanner";
import { adminFetch } from "../../../auth/adminUnlock";
import { KIND_LABELS, matchesEvent, mergeNewest, partIdsOf, readableMessage, recordLink, timeAgo, type ActivityEvent, type EventsReply, type PartLabel } from "./activityData";
import { fieldLabel } from "../../info/changeLog/changeLogData";
import { fetchPartsByIds } from "../../../../shared/util/api/records";

const PAGE = 100;
const REFRESH_MS = 30_000;

const KIND_ICONS: Record<string, ComponentType<LucideProps>> = {
  "bom.publish": Upload,
  "part.create": FilePlus2,
  "part.revision": GitCompareArrows,
  "part.relink": Link2,
  "part.delete": FileX2,
  "part.type": Tag,
  "bom.type": Tag,
  "workOrder.create": ClipboardList,
  "workOrder.save": ClipboardList,
  "workOrder.part": ListChecks,
  "workOrder.cncGroup": Merge,
  "drive.organize": FolderSync,
  "parts.cleanup": Sparkles,
  "drive.fileDelete": Trash2,
  "revisions.init": Layers,
  "admin.locked": Lock,
};

export default function ActivityPage() {
  const theme = useThemeClasses();
  useDocumentTitle("Activity");
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [kind, setKind] = useState("");
  const [who, setWho] = useState("");
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [now, setNow] = useState(() => Date.now());

  const url = useCallback((before?: string | null) => {
    const q = new URLSearchParams({ limit: String(PAGE) });
    if (before) q.set("before", before);
    if (kind) q.set("kind", kind);
    return `/admin/events?${q}`;
  }, [kind]);

  // The first page for the kind picked (a new kind starts over).
  useEffect(() => {
    let cancelled = false;
    adminFetch<EventsReply>(url())
      .then((r) => {
        if (cancelled) return;
        setEvents(r.events ?? []);
        setNext(r.next ?? null);
        setError(null);
      })
      .catch((err) => { if (!cancelled) setError(err); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => {
      cancelled = true;
    };
  }, [url]);

  // Every 30 s: the newest page, merged on top; "10 min ago" moves on too.
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
      if (document.hidden) return;
      adminFetch<EventsReply>(url())
        .then((r) => setEvents((shown) => mergeNewest(r.events ?? [], shown)))
        .catch(() => undefined); // the next tick tries again; the first load shows errors
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [url]);

  const loadMore = async () => {
    if (!next) return;
    setLoadingMore(true);
    try {
      const r = await adminFetch<EventsReply>(url(next));
      setEvents((shown) => [...shown, ...(r.events ?? []).filter((e) => !shown.some((s) => s.id === e.id))]);
      setNext(r.next ?? null);
    } catch (err) {
      setError(err);
    } finally {
      setLoadingMore(false);
    }
  };

  // The parts named by work-order line edits, for "2714-1111 (Bracket)" instead of an id.
  const [parts, setParts] = useState<Map<string, PartLabel>>(new Map());
  useEffect(() => {
    const wanted = [...new Set(events.flatMap(partIdsOf))].filter((id) => !parts.has(id));
    if (wanted.length === 0) return;
    let cancelled = false;
    fetchPartsByIds(wanted)
      .then((found) => {
        if (cancelled) return;
        setParts((known) => {
          const merged = new Map(known);
          // Unknown ones too, so they aren't asked for again.
          for (const id of wanted) merged.set(id, found.get(id) ?? {});
          return merged;
        });
      })
      .catch(() => undefined); // the id is shown instead
    return () => {
      cancelled = true;
    };
  }, [events, parts]);
  const message = (e: ActivityEvent) => readableMessage(e, parts, fieldLabel);

  const people = useMemo(() => [...new Set(events.map((e) => e.who).filter((w): w is string => !!w))].sort(), [events]);
  // The text filter looks at the line as shown ("2714-1111 (Bracket)", not an id).
  const shown = useMemo(() => events.filter((e) => matchesEvent({ ...e, message: readableMessage(e, parts, fieldLabel) }, who, text)), [events, who, text, parts]);
  const select = `border rounded-lg px-3 py-2 text-sm ${theme.input}`;

  return (
    <div className={`min-h-screen p-4 sm:p-6 transition-colors duration-200 ${theme.page}`}>
      <div className="max-w-4xl mx-auto space-y-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Activity</h1>
          <p className={`text-xs ${theme.textMuted}`}>
            Publishes, revisions, deletes, work-order changes, Drive sorts and cleanups. New ones appear every 30 seconds; about the last 5000 are kept.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <select
            value={kind}
            onChange={(e) => {
              setLoading(true);
              setKind(e.target.value);
            }}
            className={select}
            aria-label="Kind"
          >
            <option value="">Everything</option>
            {Object.entries(KIND_LABELS).map(([k, label]) => (
              <option key={k} value={k}>{label}</option>
            ))}
          </select>
          <select value={who} onChange={(e) => setWho(e.target.value)} className={select} aria-label="Person">
            <option value="">Everyone</option>
            {people.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
          <input
            type="search"
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Filter by assembly, part or text…"
            className={`${select} flex-1 min-w-[12rem]`}
          />
        </div>

        {error != null && <ErrorBanner title="Couldn't load the activity" className="p-3 rounded-lg text-sm" error={error} />}
        {loading && events.length === 0 && <p className={`text-sm ${theme.textMuted}`}>Loading…</p>}
        {!loading && shown.length === 0 && (
          <p className={`text-sm ${theme.textMuted}`}>{events.length === 0 ? "Nothing recorded yet." : "Nothing matches the filters in what's loaded."}</p>
        )}

        <ul className={`border rounded-xl divide-y divide-zinc-500/20 ${theme.cardWithText} ${shown.length === 0 ? "hidden" : ""}`}>
          {shown.map((e) => {
            const Icon = KIND_ICONS[e.kind] ?? ClipboardList;
            // A deleted record has nothing left to open.
            const link = /delete$/i.test(e.kind) ? null : recordLink(e.record);
            return (
              <li key={e.id} className="flex gap-3 px-4 py-2.5">
                <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${e.kind === "admin.locked" || e.kind.endsWith("elete") ? "text-red-500" : "text-blue-500"}`} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="text-sm break-words">
                    {link ? (
                      <Link to={link} className="hover:text-blue-500">{message(e)}</Link>
                    ) : (
                      message(e)
                    )}
                    <TeamAccountTag via={e.actedVia} />
                  </div>
                  <div className={`text-xs ${theme.textMuted}`}>
                    <span title={new Date(e.at).toLocaleString("en-GB", { timeZone: "Asia/Jerusalem" })}>{timeAgo(e.at, now)}</span>
                    {" · "}
                    {KIND_LABELS[e.kind] ?? e.kind}
                  </div>
                </div>
              </li>
            );
          })}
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
