/** The change log (server: GET /api/admin/audit): every write, by anyone, with field before → after. */

export interface AuditChange {
  field: string;
  before?: unknown;
  after?: unknown;
}

export interface AuditEntry {
  id: string;
  at: string;
  who?: string;
  via?: string;
  /** "shared account": done on the team's shared Google account, as `who`. */
  actedVia?: string;
  requestId?: string;
  action: "create" | "update" | "delete" | "repair" | "init" | string;
  collection: "part" | "bom" | "workOrder" | "driveFile" | "system" | string;
  recordId?: string;
  recordName?: string;
  changes: AuditChange[];
}

export type AuditGroup =
  | { kind: "entry"; entry: AuditEntry }
  | { kind: "publish"; who?: string; from: string; to: string; count: number; entries: AuditEntry[] };

export interface AuditReply {
  groups: AuditGroup[];
  next: string | null;
}

export const COLLECTION_LABELS: Record<string, string> = {
  part: "Parts",
  bom: "Assemblies",
  workOrder: "Work orders",
  driveFile: "Drive files",
  system: "System",
};

export const VIA_LABELS: Record<string, string> = {
  website: "website",
  extension: "extension",
  "admin-secret": "admin secret",
  script: "script",
  "server (cleanup after a publish)": "server cleanup",
};

export const ACTION_LABELS: Record<string, string> = {
  create: "created",
  update: "changed",
  delete: "deleted",
  repair: "repaired",
  init: "set up",
};

/** Field names in words (work-order lines, a few part / BOM fields). */
const FIELD_LABELS: Record<string, string> = {
  statusCode: "status",
  Priority: "priority",
  manufacturingMethod: "method",
  productionMakingOwner: "owner",
  approxArrivalDate: "ETC",
  engineer: "designer",
  catalogNumber: "Catalog No.",
  wantStl: "keeps STL",
  wantParasolid: "keeps Parasolid",
  markedStandard: "marked standard",
  isStandardContent: "Standard Content",
  partType: "part type",
  cncGroups: "CNC merges",
  subAssemblies: "sub-assemblies",
  // A fingerprint of the part's shape (revisions go up only when it changes).
  geometryHash: "shape",
};

/** A stored field name in words ("statusCode" → "status"). */
export const fieldLabel = (f: string) => FIELD_LABELS[f] ?? f;

/** A value as one short line ("—" for none). */
export function formatValue(v: unknown): string {
  if (v === null || v === undefined || v === "") return "—";
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  if (Array.isArray(v)) return v.map(formatValue).join(", ");
  const s = JSON.stringify(v);
  return s.length > 140 ? `${s.slice(0, 140)}…` : s;
}

/** Part / BOM ids a change mentions (work-order lines, BOM lists), to look their names up. */
export function idsInChange(c: AuditChange): string[] {
  const ids: string[] = [];
  const line = /^parts\[(.+?)\]\./.exec(c.field);
  if (line) ids.push(line[1]);
  if (c.field === "parts" || c.field === "subAssemblies") {
    const before = (c.before ?? {}) as { removed?: string[] };
    const after = (c.after ?? {}) as { added?: string[]; quantity?: string[] };
    ids.push(...(before.removed ?? []), ...(after.added ?? []));
    for (const q of after.quantity ?? []) ids.push(String(q).split(":")[0].trim());
  }
  return ids;
}

interface ChangeLine {
  /** What changed, in words ("material", "Bracket · status", "parts"). */
  label: string;
  /** "Aluminum → Steel" shown as before (struck) and after; or one text when there's no before / after pair. */
  before?: string;
  after?: string;
  text?: string;
}

/** One change in words, with part names when known (`names`: id → name). */
export function describeChange(c: AuditChange, names: Map<string, string> = new Map()): ChangeLine {
  const name = (id: string) => names.get(id) || id;
  // Drive files re-exported: one line, no ids.
  if (c.field === "files") return { label: "files", text: formatValue(c.after) };
  // The shape's fingerprint: its values mean nothing to read.
  if (c.field === "geometryHash") return { label: "shape", text: c.before ? "changed" : "recorded" };
  // A work order's line: parts[<partID>].<field>.
  const line = /^parts\[(.+?)\]\.(.+)$/.exec(c.field);
  if (line) return { label: `${name(line[1])} · ${fieldLabel(line[2])}`, before: formatValue(c.before), after: formatValue(c.after) };
  // A BOM's parts / sub-assemblies: removed → added, quantities.
  if (c.field === "parts" || c.field === "subAssemblies") {
    const removed = ((c.before ?? {}) as { removed?: string[] }).removed ?? [];
    const after = (c.after ?? {}) as { added?: string[]; quantity?: string[] };
    const what = c.field === "parts" ? ["part", "parts"] : ["sub-assembly", "sub-assemblies"];
    const n = (k: number) => `${k} ${k === 1 ? what[0] : what[1]}`;
    const bits: string[] = [];
    if (after.added?.length) bits.push(`+${n(after.added.length)} (${after.added.map(name).join(", ")})`);
    if (removed.length) bits.push(`−${n(removed.length)} (${removed.map(name).join(", ")})`);
    for (const q of after.quantity ?? []) {
      const [id, rest] = String(q).split(/:(.*)/s);
      bits.push(`qty ${name(id.trim())}${rest ?? ""}`);
    }
    return { label: fieldLabel(c.field), text: bits.join(" · ") || "changed" };
  }
  return { label: fieldLabel(c.field), before: formatValue(c.before), after: formatValue(c.after) };
}

/** Where an entry's record opens ("driveFile" / "system" have no page). */
export function recordPath(e: AuditEntry): string | null {
  if (!e.recordId) return null;
  const id = encodeURIComponent(e.recordId);
  if (e.collection === "part") return `/partSearch?part=${id}`;
  if (e.collection === "bom") return `/bom/${id}`;
  if (e.collection === "workOrder") return `/workOrder/${id}`;
  return null;
}

/** The next page's groups after the ones shown; a publish group cut by the page joins its continuation. */
export function appendGroups(shown: AuditGroup[], next: AuditGroup[]): AuditGroup[] {
  if (shown.length === 0 || next.length === 0) return [...shown, ...next];
  const last = shown[shown.length - 1];
  const first = next[0];
  if (last.kind === "publish" && first.kind === "publish" && last.who === first.who) {
    const known = new Set(last.entries.map((e) => e.id));
    const extra = first.entries.filter((e) => !known.has(e.id));
    const joined: AuditGroup = { ...last, from: first.from < last.from ? first.from : last.from, count: last.count + extra.length, entries: [...last.entries, ...extra] };
    return [...shown.slice(0, -1), joined, ...next.slice(1)];
  }
  return [...shown, ...next];
}

/** Every entry of the groups (for name lookups and filters). */
export const entriesOf = (groups: AuditGroup[]): AuditEntry[] => groups.flatMap((g) => (g.kind === "entry" ? [g.entry] : g.entries));
