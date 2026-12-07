import { errorLine } from "../util/errorToast";
import { useEffect, useState } from "react";
import { ApiRequestError, fetchFromApi, setAuthHooks } from "../../shared/util/api/ApiService";
import { strings } from "./auth.strings";
import { reopenPendingPick, startPendingPick } from "./sharedAccount";

/**
 * Website sign-in with a team Google account. The Google ID token (from the
 * "Sign in with Google" button, googleSignIn.ts) is checked once by the
 * server (POST /auth/google), which answers with its own token (30 days),
 * kept here (localStorage) and sent as `Authorization: Bearer` with every
 * request (ApiService). Signed out, the website can only look at BOMs and
 * parts. Cookies aren't used: the website and the server are on different
 * sites, and browsers block those cookies.
 */

interface SessionUser {
  email: string;
  name: string;
  picture?: string;
  role: "member" | "admin";
  /** "shared account": signed in with the team's shared Google account, acting as this member. */
  actedVia?: string;
}

interface Session {
  token: string;
  expiresAt: string;
  user: SessionUser;
}

const SESSION_KEY = "bom-session";
const CHANGE_EVENT = "bom-session-change";

function readSession(): Session | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Session;
    if (!s?.token || !s.user?.email) return null;
    if (s.expiresAt && new Date(s.expiresAt).getTime() <= Date.now()) return null;
    return s;
  } catch {
    return null;
  }
}

let current: Session | null = readSession();

function setSession(next: Session | null): void {
  current = next;
  try {
    if (next) localStorage.setItem(SESSION_KEY, JSON.stringify(next));
    else localStorage.removeItem(SESSION_KEY);
  } catch {
    // Storage blocked: signed in for this page only.
  }
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

export function getSession(): Session | null {
  return current;
}

// Every request carries the token; a "sign in required" answer means it's gone
// (expired, or the email was taken off the team list): show signed out.
setAuthHooks({
  getToken: () => current?.token ?? null,
  onSignInRequired: () => {
    if (current) setSession(null);
  },
  // The team's shared account without a person picked: ask for one, or sign in again.
  onNameRequired: () => {
    if (!reopenPendingPick() && current) setSession(null);
  },
});

/** The current session (null signed out); follows sign-in / sign-out in this tab and others. */
export function useSession(): Session | null {
  const [session, setState] = useState<Session | null>(current);
  useEffect(() => {
    const update = () => setState(current);
    const fromOtherTab = (e: StorageEvent) => {
      if (e.key === SESSION_KEY) {
        current = readSession();
        update();
      }
    };
    window.addEventListener(CHANGE_EVENT, update);
    window.addEventListener("storage", fromOtherTab);
    return () => {
      window.removeEventListener(CHANGE_EVENT, update);
      window.removeEventListener("storage", fromOtherTab);
    };
  }, []);
  return session;
}
/** Signed in as the admin account (ADMIN_EMAIL on the server). */
export const isAdmin = (s: Session | null): boolean => s?.user.role === "admin";

type SignInResult =
  | { ok: true; user: SessionUser }
  | { ok: false; reason: "not-allowed"; email: string }
  /** The team's shared account: the name prompt is open (sharedAccount.ts). */
  | { ok: false; reason: "name-required" }
  | { ok: false; reason: "error"; message: string };

/** Sends Google's ID token to the server; signed in when the email is on the team list. */
export async function signInWithGoogleCredential(credential: string): Promise<SignInResult> {
  try {
    const reply = await fetchFromApi<Session>("/auth/google", { method: "POST", body: JSON.stringify({ credential }) });
    setSession(reply);
    return { ok: true, user: reply.user };
  } catch (err) {
    if (err instanceof ApiRequestError && err.code === "NAME_REQUIRED" && err.pendingPick) {
      startPendingPick(err.pendingPick.token, err.pendingPick.expiresAt);
      return { ok: false, reason: "name-required" };
    }
    if (err instanceof ApiRequestError && err.statusCode === 403 && err.code === "NOT_ALLOWED") {
      const email = typeof err.fields?.email === "string" ? err.fields.email : emailFromError(err);
      return { ok: false, reason: "not-allowed", email };
    }
    return { ok: false, reason: "error", message: errorLine(err, "Signing in") };
  }
}

/** The server puts the refused email beside the code (not in `fields`); ApiRequestError keeps only known keys, so read it from the message as a fallback. */
function emailFromError(err: ApiRequestError): string {
  return /[^\s<>"]+@[^\s<>"]+/.exec(err.message)?.[0] ?? strings.t("thisAccount");
}

/** Checks the stored token with the server (on load): dropped if it's no longer good. */
export async function confirmSession(): Promise<void> {
  if (!current) return;
  try {
    const reply = await fetchFromApi<{ user: SessionUser; expiresAt?: string }>("/auth/me");
    if (current && reply?.user) setSession({ ...current, user: reply.user, expiresAt: reply.expiresAt ?? current.expiresAt });
  } catch (err) {
    // A 401 already signed out (onSignInRequired); offline / server asleep keeps the session.
    if (err instanceof ApiRequestError && err.statusCode === 401) setSession(null);
  }
}

/** The member's session from the shared account's name prompt (a pick or a switch). */
export function adoptSession(next: Session): void {
  setSession(next);
}

/** Signed in through the team's shared Google account. */
export const isSharedAccount = (s: Session | null): boolean => !!s?.user.actedVia;

export function signOut(): void {
  setSession(null);
  try {
    window.google?.accounts.id.disableAutoSelect();
  } catch {
    // Google's script not loaded: nothing to tell it.
  }
}

/**
 * A table's columns with every editable cell read-only (signed out): buttons
 * (Open Onshape, downloads) keep their own rule, as they don't change anything.
 */
export function readOnlyColumns<C extends { type: string; isDisabled?: (row: never) => boolean }>(columns: C[]): C[] {
  return columns.map((c) => (c.type === "button" ? c : { ...c, isDisabled: () => true }));
}
