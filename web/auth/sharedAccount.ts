/**
 * The team's shared Google account (server: TEAM_SHARED_EMAIL, API.md "The
 * team's shared account"), on the website:
 * 1. Signing in with it: POST /auth/google answers 403 NAME_REQUIRED with a
 *    pendingToken (10 minutes, one pick; not a session). It's kept here, in
 *    memory only, and the name prompt opens (SharedNamePrompt, in MainLayout).
 * 2. POST /auth/shared/name { name } with that token: one member gives their
 *    session (12 hours from the Google sign-in), several give their full
 *    names to choose from, others are said in plain words.
 * 3. "Switch person": the same request with the shared session itself; the
 *    new session (another member, same expiry) replaces the stored one.
 * A 401 NAME_REQUIRED from any other request (ApiService's onNameRequired)
 * opens the prompt when a pick is pending; otherwise it means signing in again.
 */
import { authHeader } from "../../shared/util/api/ApiService";
import { recordApi } from "../../shared/util/debug/trail";
import { apiUrl } from "../../src/util/backendHost";
import { isolate } from "../../shared/i18n/language";
import { adminName } from "../../shared/util/api/friendlyError";
import { strings } from "./auth.strings";

export interface PickedSession {
  token: string;
  expiresAt: string;
  user: { email: string; name: string; picture?: string; role: "member" | "admin"; actedVia?: string };
}

export type PickResult =
  /** The member's session. */
  | { kind: "picked"; session: PickedSession }
  /** Several members have that name: their full names, to choose from. */
  | { kind: "ambiguous"; matches: string[] }
  | { kind: "not-found" }
  | { kind: "bad-name" }
  | { kind: "too-many" }
  /** The sign-in is over (or this session can't pick): sign in with Google again. */
  | { kind: "sign-in" }
  /** The server has no shared account set up. */
  | { kind: "not-set-up" }
  /** No answer, or one this doesn't know. */
  | { kind: "failed" };

// ---- The pending pick (after signing in with the shared account), and whether the prompt is open.

interface Pending {
  token: string;
  expiresAt: number;
}

export type PromptMode = "pick" | "switch";

let pending: Pending | null = null;
let prompt: PromptMode | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** The pending token, while it's still good. */
export function pendingToken(): string | null {
  if (pending && pending.expiresAt <= Date.now()) pending = null;
  return pending?.token ?? null;
}

/** Keeps the pending token from POST /auth/google's NAME_REQUIRED reply, and opens the prompt. */
export function startPendingPick(token: string, expiresAt: unknown): void {
  const at = typeof expiresAt === "string" ? Date.parse(expiresAt) : NaN;
  pending = { token, expiresAt: Number.isFinite(at) ? at : Date.now() + 10 * 60_000 };
  prompt = "pick";
  emit();
}

/** Opens the prompt to switch person (the shared session's own "Not X?"). */
export function openSwitchPrompt(): void {
  prompt = "switch";
  emit();
}

/** Re-opens the prompt for a pending pick (a 401 NAME_REQUIRED); false when none is pending. */
export function reopenPendingPick(): boolean {
  if (!pendingToken()) return false;
  prompt = "pick";
  emit();
  return true;
}

/** Closes the prompt; a cancelled pick forgets its token. */
export function closePrompt(): void {
  if (prompt === "pick") pending = null;
  prompt = null;
  emit();
}

/** Done: the pending token is used up. */
export function finishPick(): void {
  pending = null;
  prompt = null;
  emit();
}

export const promptMode = (): PromptMode | null => prompt;

export function subscribePrompt(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

// ---- The request.

/** Reads the server's answer to POST /auth/shared/name. */
export function pickResult(status: number, body: unknown): PickResult {
  const b = (body && typeof body === "object" ? body : {}) as { code?: unknown; matches?: unknown; token?: unknown; expiresAt?: unknown; user?: unknown };
  const code = typeof b.code === "string" ? b.code : "";
  const user = b.user as PickedSession["user"] | undefined;
  if (status >= 200 && status < 300 && typeof b.token === "string" && typeof b.expiresAt === "string" && user && typeof user === "object" && typeof user.email === "string") {
    return { kind: "picked", session: { token: b.token, expiresAt: b.expiresAt, user: { ...user, name: typeof user.name === "string" ? user.name : "" } } };
  }
  if (status === 409 && code === "NAME_AMBIGUOUS") {
    const matches = Array.isArray(b.matches) ? b.matches.filter((m): m is string => typeof m === "string" && m.trim() !== "") : [];
    return matches.length ? { kind: "ambiguous", matches: [...new Set(matches)].slice(0, 20) } : { kind: "not-found" };
  }
  if (status === 400) return code === "BAD_NAME" ? { kind: "bad-name" } : { kind: "not-found" };
  if (status === 429) return { kind: "too-many" };
  if (status === 401 || status === 403) return { kind: "sign-in" };
  // 503 is also the server starting or being updated: then it's "try again".
  if (status === 503 && !["DEPLOYING", "STARTING", "DB_UNAVAILABLE"].includes(code)) return { kind: "not-set-up" };
  return { kind: "failed" };
}

/**
 * Sends the typed (or chosen) name: with the pending token for a pick, with
 * the current session for a switch. The name goes only in the body (the
 * Details trail keeps just the path).
 */
export async function sendSharedName(name: string, mode: PromptMode): Promise<PickResult> {
  const token = mode === "pick" ? pendingToken() : null;
  if (mode === "pick" && !token) return { kind: "sign-in" };
  const started = Date.now();
  const res = await fetch(apiUrl("/auth/shared/name"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "x-client-secret": import.meta.env.VITE_CLIENT_SECRET ?? "",
      ...(token ? { Authorization: `Bearer ${token}` } : authHeader()),
    },
    body: JSON.stringify({ name }),
  }).catch(() => null);
  recordApi("POST", "/auth/shared/name", res?.status, Date.now() - started);
  if (!res) return { kind: "failed" };
  return pickResult(res.status, await res.json().catch(() => null));
}

/** What a result says (null: nothing, e.g. picked or several names). */
export function pickMessage(result: PickResult | null): string | null {
  const { t } = strings;
  const admin = isolate(adminName());
  switch (result?.kind) {
    case "not-found":
      return t("sharedNotFound", { admin });
    case "bad-name":
      return t("sharedBadName");
    case "too-many":
      return t("sharedTooMany");
    case "not-set-up":
      return t("sharedNotSetUp", { admin });
    case "sign-in":
      return t("sharedSignInAgain");
    case "failed":
      return t("sharedFailed");
    default:
      return null;
  }
}
