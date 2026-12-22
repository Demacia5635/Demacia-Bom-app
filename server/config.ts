// The one place the server reads its environment. Importing this module loads
// server/.env first (dotenv), so every value below is ready whichever module
// is imported first.
import 'dotenv/config';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const PORT = process.env.PORT || 5050;

/** The server's own version, from server/package.json (the root package.json's version is the extension's). */
export const SERVER_VERSION: string = (() => {
    try {
        return JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')).version ?? 'unknown';
    } catch {
        return 'unknown';
    }
})();

/** When this server process started (shown by GET /api). */
export const STARTED_AT = new Date().toISOString();

export const MONGODB_URI = process.env.MONGODB_URI;

/**
 * Shared secret the frontend sends as x-client-secret. Required: without it
 * the auth check compared the header against undefined, so requests with no
 * header at all passed and the whole API was open.
 */
export const CLIENT_SECRET: string = process.env.CLIENT_SECRET ?? "";
if (!CLIENT_SECRET) {
    throw new Error("CLIENT_SECRET is not set. Add it to server/.env (or the host's environment variables); the server won't start without it.");
}

// The local dev servers, allowed only outside production.
/**
 * Secret for the admin routes (sorting the Drive folders), sent as
 * x-admin-secret. Set only on the host, never in the website or extension.
 * Not set: the admin routes don't exist (404).
 */
export const ADMIN_SECRET: string = process.env.ADMIN_SECRET ?? "";
/** Shortest ADMIN_SECRET the server starts with (security review L10); under 32 only warns (server.ts). */
const MIN_ADMIN_SECRET_LENGTH = 16;
if (ADMIN_SECRET && ADMIN_SECRET.length < MIN_ADMIN_SECRET_LENGTH) {
    throw new Error(`ADMIN_SECRET is too short (${ADMIN_SECRET.length} characters): use at least ${MIN_ADMIN_SECRET_LENGTH}, better 32 or more random characters (e.g. openssl rand -hex 24). Leave it empty to turn the admin routes off.`);
}

/** Google sign-in (website): the Web OAuth client ID its ID tokens must be issued for. */
const GOOGLE_SIGNIN_CLIENT_ID: string = (process.env.GOOGLE_SIGNIN_CLIENT_ID ?? "").trim();
/** The OAuth client IDs a Google ID token may be for (GOOGLE_SIGNIN_CLIENT_ID may list several, comma-separated). */
export const GOOGLE_SIGNIN_CLIENT_IDS: string[] = GOOGLE_SIGNIN_CLIENT_ID.split(",").map((id) => id.trim()).filter(Boolean);
/**
 * The extension's sign-in (plan C):
 * - "optional" (default, during the rollout): the extension's routes take a
 *   session, or the old rights (an extension Origin, or no Origin) as before;
 * - "required" (once every extension signs in): only a session. Writes
 *   without one get 401 SIGN_IN_REQUIRED.
 * Anything else stops the server, so a typo can't leave the old rights on.
 */
export const EXTENSION_SIGNIN: "optional" | "required" = (() => {
    const value = (process.env.EXTENSION_SIGNIN ?? "").trim().toLowerCase() || "optional";
    if (value !== "optional" && value !== "required") {
        throw new Error(`EXTENSION_SIGNIN must be "optional" or "required" (it is "${process.env.EXTENSION_SIGNIN}").`);
    }
    return value;
})();
/**
 * How many proxies in front of the server Express trusts for req.ip
 * ("trust proxy"). On Render (checked live on 2026-12-03) the X-Forwarded-For
 * chain is <client>, <Cloudflare>, <Render internal>, then the socket peer is
 * Render's: 3 hops, so req.ip is the address Cloudflare saw. Entries a client
 * forges sit further left and are ignored. A whole number 0-10; anything else
 * stops the server, since a wrong value shares one key between all clients.
 */
export const TRUST_PROXY_HOPS: number = (() => {
    const raw = (process.env.TRUST_PROXY_HOPS ?? "").trim();
    if (raw === "") return 3;
    const hops = Number(raw);
    if (!Number.isInteger(hops) || hops < 0 || hops > 10) {
        throw new Error(`TRUST_PROXY_HOPS must be a whole number from 0 to 10 (it is "${process.env.TRUST_PROXY_HOPS}").`);
    }
    return hops;
})();
/** Signs the website's session tokens (HMAC). Not set: sign-in is off. */
export const SESSION_SECRET: string = process.env.SESSION_SECRET ?? "";
// A short secret could be guessed and sessions forged (security review L5).
if (SESSION_SECRET && SESSION_SECRET.length < 32) {
    throw new Error("SESSION_SECRET is too short: use at least 32 characters (a long random string). Leave it empty to turn sign-in off.");
}
/** The one admin account (lower case); not in the CSV, so editing the CSV can't make anyone admin. */
export const ADMIN_EMAIL: string = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
/**
 * The team's shared Google account (lower case), or "" (off). Signing in with
 * it asks for a first name from the team list, and the session then acts as
 * that member (services/auth/sharedAccount.ts). Never a session of its own,
 * and never the admin.
 */
export const TEAM_SHARED_EMAIL: string = (() => {
    const email = (process.env.TEAM_SHARED_EMAIL ?? "").trim().toLowerCase();
    if (!email) return "";
    if (!/^[^\s@]+@[^\s@]+$/.test(email)) throw new Error("TEAM_SHARED_EMAIL must be an email address: the team's shared Google account.");
    if (email === ADMIN_EMAIL) throw new Error("TEAM_SHARED_EMAIL can't be ADMIN_EMAIL: the admin signs in with their own account.");
    return email;
})();
/**
 * Kill switch: shared-account sessions whose Google sign-in was before this
 * time stop working (ms; 0 = none). Set it to now to sign everyone on the
 * shared account out without changing SESSION_SECRET.
 */
export const SHARED_SESSIONS_SINCE: number = (() => {
    const raw = (process.env.SHARED_SESSIONS_SINCE ?? "").trim();
    if (!raw) return 0;
    const at = Date.parse(raw);
    if (Number.isNaN(at)) throw new Error("SHARED_SESSIONS_SINCE must be a date and time, e.g. 2026-12-08T18:00:00Z. Leave it empty for none.");
    return at;
})();
/** Longest ADMIN_NAME the server starts with. */
const MAX_ADMIN_NAME_LENGTH = 50;
/**
 * Who to send a screenshot of an unexpected error to ("Something went wrong.
 * Take a screenshot of this and send it to <name>"), shown by the website and
 * the extension panel; GET /api gives it as adminName. Plain text, spaces
 * collapsed. Not set: "" and the clients say "the team's admin".
 */
export const ADMIN_NAME: string = (() => {
    const name = (process.env.ADMIN_NAME ?? "").trim().replace(/\s+/g, " ");
    if (name.length > MAX_ADMIN_NAME_LENGTH)
        throw new Error(`ADMIN_NAME is too long (${name.length} characters): use at most ${MAX_ADMIN_NAME_LENGTH}, e.g. a first name.`);
    if (/[\p{Cc}<>]/u.test(name)) throw new Error("ADMIN_NAME must be plain text: no control characters or < >.");
    return name;
})();
/** Longest ISSUES_FOLDER_URL accepted. */
const MAX_ISSUES_FOLDER_URL_LENGTH = 500;
/**
 * ISSUES_FOLDER_URL, checked: the Google Drive folder where people put
 * screenshots of problems (GET /api gives it as issuesFolderUrl). Only an
 * https link on drive.google.com; anything else is ignored ("" and a
 * `problem` that server.ts warns about at startup), so a typo can't send
 * people to another site.
 */
export function issuesFolderUrl(raw: string | undefined): { url: string; problem?: string } {
    const value = (raw ?? "").trim();
    if (!value) return { url: "" };
    const ignored = (why: string) => ({ url: "", problem: `ISSUES_FOLDER_URL ignored: ${why}. Use the folder's https://drive.google.com/... link.` });
    if (value.length > MAX_ISSUES_FOLDER_URL_LENGTH) return ignored(`longer than ${MAX_ISSUES_FOLDER_URL_LENGTH} characters`);
    let url: URL;
    try {
        url = new URL(value);
    } catch {
        return ignored("not a link");
    }
    if (url.protocol !== "https:") return ignored("not https");
    if (url.hostname !== "drive.google.com" || url.port) return ignored("not on drive.google.com");
    if (url.username || url.password) return ignored("it has a user name or password");
    return { url: url.href };
}
const ISSUES_FOLDER = issuesFolderUrl(process.env.ISSUES_FOLDER_URL);
/** The issues folder's link, or "" (not set, or ignored). */
export const ISSUES_FOLDER_URL: string = ISSUES_FOLDER.url;
/** Why ISSUES_FOLDER_URL was ignored (warned at startup), if it was. */
export const ISSUES_FOLDER_URL_PROBLEM: string | undefined = ISSUES_FOLDER.problem;
/**
 * The CSV (email,name) of who may sign in: ALLOWED_EMAILS_FILE, else Render's
 * Secret File, else teamemails.csv at the repo root (git-ignored).
 */
export const ALLOWED_EMAILS_FILES: string[] = (process.env.ALLOWED_EMAILS_FILE ?? "").trim()
    ? [(process.env.ALLOWED_EMAILS_FILE ?? "").trim()]
    : ["/etc/secrets/teamemails.csv", fileURLToPath(new URL("../teamemails.csv", import.meta.url))];

const defaultOrigins = process.env.NODE_ENV === "production" ? [] : [
    "http://localhost:5173",
    "http://localhost:5050",
    "http://127.0.0.1:5173",
];

const envOrigins = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

const withoutSlash = (origin: string) => origin.replace(/\/+$/, "");

/** Browser origins allowed to call the API, without trailing slashes. */
export const allowedOrigins = Array.from(new Set([...defaultOrigins, ...envOrigins].map(withoutSlash)));

/** Whether a browser origin may call the API (used by both CORS and checkAuth). */
export function isAllowedOrigin(origin: string): boolean {
    // Firefox gives the extension a random id per install, so any
    // moz-extension:// origin is accepted (the user's decision).
    return allowedOrigins.includes(withoutSlash(origin)) || /^moz-extension:\/\/[0-9a-z-]+\/?$/i.test(origin);
}

export const google = {
    clientId: process.env.GOOGLE_CLIENT_ID,
    clientSecret: process.env.GOOGLE_CLIENT_SECRET,
    redirectUri: process.env.GOOGLE_REDIRECT_URI,
    refreshToken: process.env.GOOGLE_REFRESH_TOKEN,
    imageFolderId: process.env.GOOGLE_DRIVE_IMAGE_FOLDER_ID as string,
    stlFolderId: process.env.GOOGLE_DRIVE_STL_FOLDER_ID as string,
    parasolidFolderId: process.env.GOOGLE_DRIVE_PARASOLID_FOLDER_ID as string,
    /** Work-order G-code and pictures (#40); unset: those uploads answer 503 FILES_NOT_CONFIGURED. */
    cncFolderId: process.env.GOOGLE_DRIVE_CNC_FOLDER_ID as string,
    /** Part drawings, PDF (#40); unset: drawing uploads answer 503 FILES_NOT_CONFIGURED. */
    drawingsFolderId: process.env.GOOGLE_DRIVE_DRAWINGS_FOLDER_ID as string,
};
