/**
 * The team's shared Google account (Serv's server, agreed 2026-12-08, with
 * no change to the frozen Chrome shell):
 * 1. Signing in with it gives a name-pending session (`user.namePending`);
 *    the shell keeps it like any other. Every route but the two below answers
 *    401 NAME_REQUIRED with it.
 * 2. The panel asks for a first name: POST /api/auth/shared/name { name }
 *    with that session. The server remembers the pick for this Google
 *    sign-in, and answers with the member's session.
 * 3. The panel asks the shell to renew its session (bridge session.refresh):
 *    the server's refresh gives the picked member, with the same expiry
 *    (12 h after the Google sign-in), and the shell tells every panel.
 * "Switch person" is 2 and 3 with the member's session.
 */
import { authHeader } from "../../../shared/util/api/ApiService";
import { apiUrl } from "../../../src/util/backendHost";
import type { GoogleSession } from "../../common/googleSession";

export type PickResult =
  /** The member's session. */
  | { kind: "picked"; session: GoogleSession }
  /** Several members have that name: their full names, to choose from. */
  | { kind: "ambiguous"; matches: string[] }
  | { kind: "not-found" }
  | { kind: "bad-name" }
  | { kind: "too-many" }
  /** The sign-in is over (or this session can't pick): sign in with Google again. */
  | { kind: "sign-in" }
  /** The server has no shared account set up. */
  | { kind: "not-set-up" }
  /** The server couldn't save the pick just now: try again. */
  | { kind: "not-saved" }
  /** No answer, or one this doesn't know. */
  | { kind: "failed" };

/** Sends the typed (or chosen) name for the current session. */
export async function pickSharedName(name: string): Promise<PickResult> {
  const res = await fetch(apiUrl("/auth/shared/name"), {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "x-client-secret": import.meta.env.VITE_CLIENT_SECRET ?? "",
      ...authHeader(),
    },
    body: JSON.stringify({ name }),
  }).catch(() => null);
  if (!res) return { kind: "failed" };
  const body = (await res.json().catch(() => null)) as { code?: unknown; matches?: unknown; token?: unknown; expiresAt?: unknown; user?: unknown } | null;
  const code = typeof body?.code === "string" ? body.code : "";
  if (res.ok && typeof body?.token === "string" && typeof body.expiresAt === "string" && body.user && typeof body.user === "object") {
    return { kind: "picked", session: { token: body.token, expiresAt: body.expiresAt, user: body.user as GoogleSession["user"] } };
  }
  if (res.status === 409 && code === "NAME_AMBIGUOUS") {
    const matches = Array.isArray(body?.matches) ? body.matches.filter((m): m is string => typeof m === "string" && m.trim() !== "") : [];
    return matches.length ? { kind: "ambiguous", matches: [...new Set(matches)] } : { kind: "not-found" };
  }
  if (res.status === 400) return code === "BAD_NAME" ? { kind: "bad-name" } : { kind: "not-found" };
  if (res.status === 429) return { kind: "too-many" };
  if (res.status === 401 || res.status === 403) return { kind: "sign-in" };
  if (res.status === 503 && code === "PICK_NOT_SAVED") return { kind: "not-saved" };
  // 503 without a code: not set up; with one, the server is starting or being updated ("try again").
  if (res.status === 503 && !code) return { kind: "not-set-up" };
  return { kind: "failed" };
}
