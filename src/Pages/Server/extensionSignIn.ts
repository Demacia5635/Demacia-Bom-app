/**
 * The #/server "Extension sign-in" section, from GET /api/admin/status's
 * extensionSignIn and unsignedWrites (server/API.md, "the extension's
 * sign-in"). An older server has neither: the section doesn't show.
 */

export interface UnsignedWrites {
  days: number;
  total: number;
  refused?: number;
  lastAt?: string | null;
  bySource?: { source: string; count: number; lastAt?: string }[];
  /** `source` per name when the server sends it (else the Browser column shows "—"). */
  byWho?: { who: string; count: number; lastAt?: string; source?: string }[];
  byRoute?: { route: string; count: number; lastAt?: string }[];
}

export interface ExtensionSignInStatus {
  extensionSignIn?: "optional" | "required" | string;
  unsignedWrites?: UnsignedWrites | null;
}

export interface ExtensionSignInView {
  mode: "optional" | "required";
  /** The mode in words (the user's wording). */
  modeLine: string;
  /** "Writes without sign-in in the last 7 days: 6 (last: 2 hours ago)" / "No writes … ✓"; null when the counts couldn't be read. */
  summary: string | null;
  zero: boolean;
  /** Required mode only: "Refused attempts: 3". */
  refusedLine: string | null;
  rows: { name: string; browser: string; writes: number; lastAt?: string }[];
}

/** "Chrome extension" → "Chrome"; "no Origin (Firefox)" → "Firefox (no Origin)". */
export function browserName(source: string | undefined): string {
  if (!source) return "—";
  const plain = /^(\w+) extension$/i.exec(source);
  if (plain) return plain[1];
  const noOrigin = /^no Origin \((.+)\)$/i.exec(source);
  if (noOrigin) return `${noOrigin[1]} (no Origin)`;
  return source;
}

/** The section's content, or null when the server doesn't report it (an older server). */
export function extensionSignInView(status: ExtensionSignInStatus, timeAgo: (iso: string) => string): ExtensionSignInView | null {
  if (status.extensionSignIn === undefined && status.unsignedWrites === undefined) return null;
  const mode = status.extensionSignIn === "required" ? "required" : "optional";
  const modeLine =
    mode === "required"
      ? "Sign-in required: old extensions can only read."
      : 'Old extensions (no sign-in) are still allowed. Switch to "required" once nobody has used one for a week.';
  const w = status.unsignedWrites;
  const days = w?.days ?? 7;
  const summary = !w
    ? null
    : w.total > 0
      ? `Writes without sign-in in the last ${days} days: ${w.total}${w.lastAt ? ` (last: ${timeAgo(w.lastAt)})` : ""}`
      : `No writes without sign-in in the last ${days} days ✓`;
  const rows = (w?.byWho ?? [])
    .map((r) => ({ name: r.who?.trim() || "(no name)", browser: browserName(r.source), writes: r.count, lastAt: r.lastAt }))
    .sort((a, b) => (b.lastAt ?? "").localeCompare(a.lastAt ?? "") || b.writes - a.writes);
  return {
    mode,
    modeLine,
    summary,
    zero: !!w && w.total === 0,
    refusedLine: mode === "required" && w ? `Refused attempts: ${w.refused ?? 0}` : null,
    rows,
  };
}
