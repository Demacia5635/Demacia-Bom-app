/**
 * The extension's Google sign-in (the user's rule: no sign-in = no
 * communication with Onshape). Used by the Chrome shell (it holds the session
 * and hands it to the hosted panel) and by Firefox's bundled panel.
 *
 * Sign-in: launchWebAuthFlow on Google with response_type=id_token and a
 * fresh nonce; the ID token goes to the server's POST /api/auth/google
 * ({ credential, client: "extension", nonce }), which answers with a 30-day
 * session token. It's kept in extension storage and renewed quietly
 * (POST /api/auth/refresh) when fewer than 15 days are left. Agreed with Serv
 * (fix/serv ad6cfa5).
 */
import { apiUrl } from "../../src/util/backendHost";

export interface GoogleSession {
  token: string;
  expiresAt: string;
  user: { email: string; name?: string; role?: string; picture?: string };
}

/** Why a sign-in didn't give a session (the sign-in screen's wording). */
export type SignInFailure = "cancelled" | "failed" | "not-on-team" | "not-set-up";

export class SignInError extends Error {
  readonly reason: SignInFailure;
  constructor(reason: SignInFailure, message: string) {
    super(message);
    this.reason = reason;
  }
}

const STORAGE_KEY = "googleSession";
const REFRESH_WHEN_DAYS_LEFT = 15;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Chrome's `chrome` or Firefox's `browser` (both have identity + storage). */
const ext = (): typeof chrome => ((globalThis as { browser?: typeof chrome }).browser ?? chrome);

const clientSecretHeader = (): Record<string, string> => ({ "x-client-secret": import.meta.env.VITE_CLIENT_SECRET ?? "" });

/** A session that hasn't expired (with a minute to spare). */
export function isValid(session: GoogleSession | null | undefined, now = Date.now()): session is GoogleSession {
  if (!session?.token || !session.expiresAt) return false;
  const expires = Date.parse(session.expiresAt);
  return Number.isFinite(expires) && expires - 60_000 > now;
}

/** Whether to renew it quietly now. */
export function needsRefresh(session: GoogleSession, now = Date.now()): boolean {
  return Date.parse(session.expiresAt) - now < REFRESH_WHEN_DAYS_LEFT * DAY_MS;
}

export async function readSession(): Promise<GoogleSession | null> {
  try {
    const stored = (await ext().storage.local.get(STORAGE_KEY))[STORAGE_KEY] as GoogleSession | undefined;
    return isValid(stored) ? stored : null;
  } catch {
    return null;
  }
}

async function writeSession(session: GoogleSession | null): Promise<void> {
  if (session) await ext().storage.local.set({ [STORAGE_KEY]: session });
  else await ext().storage.local.remove(STORAGE_KEY);
}

/** Calls back whenever the stored session changes (another panel signed in or out, a refresh). */
export function onSessionChange(callback: (session: GoogleSession | null) => void): () => void {
  const listener = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area !== "local" || !(STORAGE_KEY in changes)) return;
    const next = changes[STORAGE_KEY].newValue as GoogleSession | undefined;
    callback(isValid(next) ? next : null);
  };
  ext().storage.onChanged.addListener(listener);
  return () => ext().storage.onChanged.removeListener(listener);
}

/** A random nonce for one sign-in: 32 bytes, base64url (Serv: 16-128 of [A-Za-z0-9_-]). */
export function newNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Google's sign-in page for this extension (`redirectUri` = identity.getRedirectURL()). */
export function googleAuthUrl(clientId: string, redirectUri: string, nonce: string): string {
  const q = new URLSearchParams({
    client_id: clientId,
    response_type: "id_token",
    redirect_uri: redirectUri,
    scope: "openid email profile",
    nonce,
    prompt: "select_account",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

/** The ID token in Google's redirect (`#id_token=...`), or null. */
export function idTokenFromRedirect(redirect: string | undefined): string | null {
  if (!redirect) return null;
  const hash = redirect.split("#")[1] ?? "";
  return new URLSearchParams(hash).get("id_token");
}

/** Signs in with Google (a Google window opens) and stores the session. */
export async function signIn(): Promise<GoogleSession> {
  const clientId = import.meta.env.VITE_GOOGLE_SIGNIN_CLIENT_ID ?? "";
  if (!clientId) throw new SignInError("not-set-up", "Google sign-in isn't set up for this build.");
  const nonce = newNonce();
  let redirect: string | undefined;
  try {
    redirect = await ext().identity.launchWebAuthFlow({
      url: googleAuthUrl(clientId, ext().identity.getRedirectURL(), nonce),
      interactive: true,
    });
  } catch (err) {
    // Closed the window, or Google couldn't be reached.
    throw new SignInError("cancelled", (err as Error)?.message || "Sign-in was cancelled");
  }
  const credential = idTokenFromRedirect(redirect);
  if (!credential) throw new SignInError("failed", "Google didn't return a sign-in");

  const res = await fetch(apiUrl("/auth/google"), {
    method: "POST",
    headers: { "Content-Type": "application/json", ...clientSecretHeader() },
    body: JSON.stringify({ credential, client: "extension", nonce }),
  }).catch(() => null);
  if (!res) throw new SignInError("failed", "The server didn't answer");
  const body = (await res.json().catch(() => null)) as (GoogleSession & { code?: string; message?: string }) | null;
  if (res.status === 403) throw new SignInError("not-on-team", body?.message || "Not on the team list");
  if (res.status === 503) throw new SignInError("not-set-up", body?.message || "Sign-in isn't set up on the server");
  if (!res.ok || !body?.token) throw new SignInError("failed", body?.message || `Sign-in failed (${res.status})`);
  const session: GoogleSession = { token: body.token, expiresAt: body.expiresAt, user: body.user };
  await writeSession(session);
  return session;
}

export async function signOut(): Promise<void> {
  await writeSession(null);
}

/**
 * Renews the session quietly when fewer than 15 days are left. Returns the
 * session to use (null = sign in again: the server refused it).
 */
export async function refreshIfNeeded(force = false): Promise<GoogleSession | null> {
  const session = await readSession();
  if (!session) return null;
  if (!force && !needsRefresh(session)) return session;
  const res = await fetch(apiUrl("/auth/refresh"), {
    method: "POST",
    headers: { Authorization: `Bearer ${session.token}`, ...clientSecretHeader() },
  }).catch(() => null);
  if (!res) return session; // server unreachable: keep the old one while it lasts
  if (res.status === 401) {
    await writeSession(null);
    return null;
  }
  const body = (await res.json().catch(() => null)) as GoogleSession | null;
  if (!res.ok || !body?.token) return session;
  const next: GoogleSession = { token: body.token, expiresAt: body.expiresAt, user: body.user };
  await writeSession(next);
  return next;
}
