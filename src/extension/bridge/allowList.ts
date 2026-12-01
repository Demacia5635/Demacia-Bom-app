/**
 * What the Chrome shell forwards to Onshape for the hosted panel (A2.1). Fixed
 * in the shell, never configurable from the website: it limits what a
 * compromised website could do with the user's Onshape session.
 *
 * - GET: whole READ families (assemblies, part studios, parts, metadata,
 *   thumbnails, document elements / microversion / name, the signed-in user,
 *   their teams). Covers everything the panel uses today and #2's Part Studio
 *   import. Path shapes are checked (24-hex IDs, w|v|m).
 * - POST: only part / element metadata, in a workspace, with a
 *   `{ properties: [...] }` body. Nothing else can be written.
 * - Everything else (DELETE, PUT, sharing, copying, feature edits...) is refused.
 *
 * The host is never part of the request: the shell adds its own tab's server.
 */

const H = "[0-9a-f]{24}";
const WVM = "[wvm]";
/** Characters encodeURIComponent leaves as they are. */
const PLAIN = "[A-Za-z0-9_.:+=~!'()*-]";
/**
 * An encoded part ID. "%2F" is allowed (part IDs like "J/D"); never an
 * encoded dot ("%2E": "%2e%2e" is a ".." segment once the URL is
 * normalized) or backslash ("%5C").
 */
const PID = `(?:${PLAIN}|%(?!2[eE]|5[cC])[0-9A-Fa-f]{2}){1,300}`;
/** One path segment below a family root: as PID, and no encoded slash ("%2F") either. */
const SEG = `(?:${PLAIN}|%(?!2[eEfF]|5[cC])[0-9A-Fa-f]{2})+`;
const ELEMENT = `/d/${H}/${WVM}/${H}/e/${H}`;

/** Read paths (after "/api" and an optional "/v<N>"). */
const GET_PATHS: RegExp[] = [
  new RegExp(`^/(assemblies|partstudios|parts)${ELEMENT}(/${SEG})*$`),
  // A part's own reads: its ID may hold an encoded slash ("J%2FD").
  new RegExp(`^/parts${ELEMENT}/partid/${PID}(/${SEG})*$`),
  new RegExp(`^/metadata${ELEMENT}(/p/${PID})?$`),
  new RegExp(`^/thumbnails${ELEMENT}(/p/${PID})?/s/\\d{1,4}x\\d{1,4}$`),
  new RegExp(`^/documents/d/${H}/${WVM}/${H}/(elements|currentmicroversion)$`),
  new RegExp(`^/documents/${H}$`),
  /^\/users\/sessioninfo$/,
  /^\/teams$/,
];

/** The only writes: metadata in a workspace. */
const POST_PATHS: RegExp[] = [new RegExp(`^/metadata/d/${H}/w/${H}/e/${H}(/p/${PID})?$`)];

const QUERY = /^[A-Za-z0-9_.,:%=&+~-]{0,2048}$/;

export type AllowResult = { ok: true; path: string } | { ok: false; reason: string };

/**
 * Whether the shell may forward this request. `path` is what the panel sent
 * ("/api/...", with an optional query); `body` the POST body. On success,
 * `path` is the checked path to append to the tab's Onshape server.
 */
export function checkOnshapeRequest(method: string, path: unknown, body?: unknown): AllowResult {
  if (typeof path !== "string" || path.length > 4096) return { ok: false, reason: "No path" };
  if (/[#\\@\s]|\/\//.test(path) || path.includes("/./") || path.includes("/../") || path.endsWith("/..")) {
    return { ok: false, reason: "Malformed path" };
  }
  const [pathname, query = "", ...extra] = path.split("?");
  if (extra.length > 0 || !QUERY.test(query)) return { ok: false, reason: "Malformed query" };
  // No dot segments, plain or encoded: URL normalization would turn them into a
  // way out of the allowed paths ("%2e%2e" is ".."), and no encoded backslash.
  if (/%2e|%5c/i.test(pathname) || pathname.split("/").some((seg) => seg === "." || seg === "..")) {
    return { ok: false, reason: "Dot segments aren't allowed" };
  }
  const match = /^\/api(\/v\d{1,2})?(\/.*)$/.exec(pathname);
  if (!match) return { ok: false, reason: "Not an Onshape API path" };
  const route = match[2];

  if (method === "GET") {
    return GET_PATHS.some((re) => re.test(route)) ? { ok: true, path } : { ok: false, reason: `Not an allowed read: ${route}` };
  }
  if (method === "POST") {
    if (!POST_PATHS.some((re) => re.test(route))) return { ok: false, reason: `Not an allowed write: ${route}` };
    if (!isMetadataBody(body)) return { ok: false, reason: "A metadata write must be { properties: [...] }" };
    return { ok: true, path };
  }
  return { ok: false, reason: `Method ${String(method)} isn't allowed` };
}

/** `{ properties: [{ propertyId, value }, ...] }` and nothing else. */
function isMetadataBody(body: unknown): boolean {
  if (!body || typeof body !== "object" || Array.isArray(body)) return false;
  const keys = Object.keys(body);
  if (keys.length !== 1 || keys[0] !== "properties") return false;
  const properties = (body as { properties: unknown }).properties;
  return (
    Array.isArray(properties) &&
    properties.length <= 200 &&
    properties.every((p) => p && typeof p === "object" && !Array.isArray(p) && typeof (p as { propertyId?: unknown }).propertyId === "string")
  );
}

/**
 * The URL the shell fetches for an allowed `path` on `server`, or null if
 * building it changed anything (normalization, another origin): the request
 * must reach exactly the path that was checked.
 */
export function onshapeUrl(server: string, path: string): string | null {
  if (!isOnshapeServer(server)) return null;
  try {
    const url = new URL(server + path);
    if (url.origin !== server || url.pathname + url.search !== path || url.hash) return null;
    return url.href;
  } catch {
    return null;
  }
}

/** After following redirects (exports go to a regional host): still Onshape? */
export function isOnshapeResponseUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return u.protocol === "https:" && /(^|\.)onshape\.com$/.test(u.hostname);
  } catch {
    return false;
  }
}

/** Links the shell may open in a new tab for the panel. */
export function isAllowedTabUrl(url: unknown, websiteOrigin: string): boolean {
  if (typeof url !== "string") return false;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    return (
      u.origin === websiteOrigin ||
      /(^|\.)onshape\.com$/.test(u.hostname) ||
      u.hostname === "drive.google.com" ||
      u.hostname === "docs.google.com"
    );
  } catch {
    return false;
  }
}

/** An Onshape server the shell may call (the tab's: cad.onshape.com or a company subdomain). */
export function isOnshapeServer(server: unknown): server is string {
  return typeof server === "string" && /^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.onshape\.com$/.test(server);
}
