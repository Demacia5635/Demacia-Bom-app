/** The activity feed's data (server: GET /api/admin/events, newest first, ~5000 kept). */
import { isPartType } from "../../../../shared/util/parts/partType";
import { strings as partTypeStrings } from "../../../util/partTypeLabel";

export interface ActivityEvent {
  id: string;
  at: string;
  kind: string;
  who?: string;
  /** "shared account": done on the team's shared Google account, as `who`. */
  actedVia?: string;
  record?: { kind: "part" | "bom" | "workOrder"; id: string; name?: string };
  /** One line ready to show, e.g. "Dana saved Plate (rev 3 → 4: material, mass)". */
  message: string;
  details?: Record<string, unknown>;
}

export interface EventsReply {
  events: ActivityEvent[];
  /** Pass as `before` for the next (older) page; null at the end. */
  next: string | null;
}

/** The kinds, in the filter's order, with their labels. */
export const KIND_LABELS: Record<string, string> = {
  "bom.publish": "Publishes",
  "part.create": "New parts",
  "part.revision": "Revisions",
  "part.relink": "Re-links",
  "part.delete": "Part deletes",
  "part.type": "Part type changes",
  "bom.type": "Assembly type changes",
  "workOrder.create": "New work orders",
  "workOrder.save": "Work order edits",
  "workOrder.part": "Work order part edits",
  "workOrder.cncGroup": "CNC merges",
  "workOrders.serials": "Work-order numbering",
  "workOrder.file": "Work-order files",
  "part.drawing": "Drawings",
  "part.filesDecided": "File decisions",
  "productionFile.trash": "Obsolete files",
  "productionFile.restore": "File restores",
  "drive.organize": "Drive sorts",
  "parts.cleanup": "Cleanups",
  "drive.fileDelete": "Drive file deletes",
  "revisions.init": "Revision start",
  "admin.locked": "Admin lock-outs",
};

/** "just now", "10 min ago", "3 h ago", "2 days ago", then the date. */
export function timeAgo(iso: string, now: number = Date.now()): string {
  const t = new Date(iso).getTime();
  if (Number.isNaN(t)) return iso;
  const s = Math.max(0, Math.round((now - t) / 1000));
  if (s < 60) return "just now";
  const m = Math.round(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 24) return `${h} h ago`;
  const d = Math.round(h / 24);
  if (d < 7) return `${d} day${d === 1 ? "" : "s"} ago`;
  return new Date(t).toLocaleDateString("en-GB", { timeZone: "Asia/Jerusalem" });
}

/** Newer events (a refresh) on top of the ones shown, each once. */
export function mergeNewest(fresh: ActivityEvent[], shown: ActivityEvent[]): ActivityEvent[] {
  const known = new Set(shown.map((e) => e.id));
  return [...fresh.filter((e) => !known.has(e.id)), ...shown];
}

/** Whether an event matches the person picked and the text (message, record name). */
export function matchesEvent(e: ActivityEvent, who: string, text: string): boolean {
  if (who && (e.who || "") !== who) return false;
  const q = text.trim().toLowerCase();
  return !q || [e.message, e.record?.name].some((v) => v?.toLowerCase().includes(q));
}

/** Where an event's record opens on the website. */
export function recordLink(record: ActivityEvent["record"]): string | null {
  if (!record?.id) return null;
  const id = encodeURIComponent(record.id);
  if (record.kind === "bom") return `/bom/${id}`;
  if (record.kind === "workOrder") return `/workOrder/${id}`;
  if (record.kind === "part") return `/partSearch?part=${id}`;
  return null;
}

/** A part as an activity line names it. */
export interface PartLabel {
  name?: string;
  catalogNumber?: string;
}

/** "2714-1111 (Bracket)", or whichever of the two is known, else the id. */
export function partLabel(id: string, part: PartLabel | undefined): string {
  const name = part?.name?.trim();
  const catalog = part?.catalogNumber?.trim();
  if (catalog && name && name !== catalog) return `${catalog} (${name})`;
  return catalog || name || id;
}

/** The part ids an event names in its details (work-order line edits), to look up. */
export function partIdsOf(e: ActivityEvent): string[] {
  const id = e.details?.partID;
  // Newer events (details.changes) name the part themselves.
  return e.kind === "workOrder.part" && typeof id === "string" && !Array.isArray(e.details?.changes) ? [id] : [];
}

/**
 * The line to show for an event. The server's message is used as it is,
 * except an OLDER work-order line edit (before the server wrote it readably,
 * with details.changes), written from its details in words: "Noa
 * changed status, priority of 2714-1111 (Bracket) in work order 2714-0000"
 * (`fieldLabel`: the Change Log's field names; `parts`: the parts looked up).
 */
export function readableMessage(e: ActivityEvent, parts: Map<string, PartLabel>, fieldLabel: (f: string) => string): string {
  if (e.kind === "part.type" || e.kind === "bom.type") return typeChangeMessage(e);
  const partID = e.details?.partID;
  const fields = e.details?.fields;
  if (e.kind !== "workOrder.part" || typeof partID !== "string" || !Array.isArray(fields)) return e.message;
  // Newer events (details.changes) already carry a readable line, with the values from → to: keep it.
  if (Array.isArray(e.details?.changes)) return e.message;
  const what = fields.map((f) => fieldLabel(String(f))).join(", ") || "something";
  const order = e.record?.name || e.record?.id || "a work order";
  return `${e.who || "Someone"} changed ${what} of ${partLabel(partID, parts.get(partID))} in work order ${order}`;
}

/**
 * A part type change (#44; details { from, to }), with the types' names:
 * "Dana set Kraken to Purchased (was Regular part)". The server's message
 * when the details aren't types.
 */
function typeChangeMessage(e: ActivityEvent): string {
  const { from, to } = e.details ?? {};
  if (!isPartType(to)) return e.message;
  const name = e.record?.name || e.record?.id || (e.kind === "bom.type" ? "an assembly" : "a part");
  const was = isPartType(from) ? ` (was ${partTypeStrings.en[from]})` : "";
  return `${e.who || "Someone"} set ${name} to ${partTypeStrings.en[to]}${was}`;
}
