/**
 * The panel's Google session (the user's rule: no sign-in = no communication
 * with Onshape; nothing else runs before it). The hosted panel asks the
 * Chrome shell, which holds the session; Firefox's bundled panel holds it
 * itself (googleSession.ts). Either way every call to our server carries it
 * (ApiService's auth hooks), and a "sign in again" answer from the server
 * signs the panel out, back to the sign-in screen.
 */
import { setAuthHooks } from "../../../shared/util/api/ApiService";
import { BridgeRequestError, bridgeRequest, isHostedPanel, onBridgeSession } from "../../common/bridge/client";
import * as local from "../../common/googleSession";
import { flushBeforeSignOut, setTelemetrySession } from "../telemetry/telemetry";
import type { GoogleSession, SignInFailure } from "../../common/googleSession";
import { isNamePending } from "./googleUser";

let current: GoogleSession | null = null;
const listeners = new Set<(session: GoogleSession | null) => void>();

function set(session: GoogleSession | null): void {
  current = session;
  setTelemetrySession(session?.user?.email ?? null);
  listeners.forEach((l) => l(session));
}

const nameRequiredListeners = new Set<() => void>();

/**
 * Every server call carries the session; the server saying "sign in" signs
 * out. "Name required" (the team's shared account with no member picked,
 * sharedAccount.ts) asks for the name instead: onNameRequired is Web's
 * optional hook in ApiService.
 */
setAuthHooks({
  getToken: () => current?.token ?? null,
  // The session is no longer valid: usage waits for the next sign-in.
  onSignInRequired: () => void signOutOfGoogle({ sendUsage: false }),
  onNameRequired: () => nameRequiredListeners.forEach((l) => l()),
} as Parameters<typeof setAuthHooks>[0]);

/** Calls back when the server asks who is using the team's shared account. */
export function onNameRequired(listener: () => void): () => void {
  nameRequiredListeners.add(listener);
  return () => nameRequiredListeners.delete(listener);
}

/** Calls back when the session changes (signed in, out, renewed, or another panel did). */
export function onGoogleSession(listener: (session: GoogleSession | null) => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * A change made elsewhere (another panel, the background's renewal). The
 * shared account's name-pending session doesn't replace the member picked
 * here from the same sign-in: an older renewal can arrive after the pick.
 */
function setFromElsewhere(session: GoogleSession | null): void {
  if (session && current && isNamePending(session.user) && !isNamePending(current.user) && session.expiresAt === current.expiresAt) return;
  set(session);
}
if (isHostedPanel()) onBridgeSession((session) => setFromElsewhere(session as GoogleSession | null));
else if (typeof chrome !== "undefined" && chrome.storage) local.onSessionChange(setFromElsewhere);

/**
 * The team member picked (or switched to) on the shared account: their
 * session is used here at once, and the stored one is renewed to it (the
 * server remembers the pick for this sign-in), so the shell, other panels
 * and Onshape calls have it too. Null from the renewal: the sign-in is over.
 */
export async function adoptPickedSession(session: GoogleSession): Promise<void> {
  set(session);
  let renewed: GoogleSession | null;
  try {
    renewed = isHostedPanel()
      ? ((await bridgeRequest<{ session: GoogleSession | null }>("session.refresh")).session ?? null)
      : await local.refreshIfNeeded(true);
  } catch {
    return; // the member's session is used here until the next renewal
  }
  if (!renewed) set(null);
  else if (!isNamePending(renewed.user)) set(renewed);
}

/** The stored session, renewed quietly when it's due (null: not signed in). */
export async function loadGoogleSession(): Promise<GoogleSession | null> {
  const session = isHostedPanel()
    ? ((await bridgeRequest<{ session: GoogleSession | null }>("session.get")).session ?? null)
    : await local.refreshIfNeeded();
  set(session);
  return session;
}

/** Why signing in didn't work, for the sign-in screen. */
export class GoogleSignInError extends Error {
  readonly reason: SignInFailure;
  constructor(reason: SignInFailure, message: string) {
    super(message);
    this.reason = reason;
  }
}

/** Opens Google's sign-in; resolves with the session, or rejects with GoogleSignInError. */
export async function signInWithGoogle(): Promise<GoogleSession> {
  try {
    const session = isHostedPanel()
      ? (await bridgeRequest<{ session: GoogleSession }>("session.signIn", {}, 10 * 60_000)).session
      : await local.signIn();
    set(session);
    return session;
  } catch (err) {
    if (err instanceof local.SignInError) throw new GoogleSignInError(err.reason, err.message);
    if (err instanceof BridgeRequestError) {
      const reason: SignInFailure = err.code === "NOT_ON_TEAM" ? "not-on-team" : err.message.startsWith("not-set-up") ? "not-set-up" : "failed";
      throw new GoogleSignInError(reason, err.message);
    }
    throw new GoogleSignInError("failed", String((err as Error)?.message || err));
  }
}

/** `sendUsage`: send the queued usage first, while the session is still valid (the Sign out button). */
export async function signOutOfGoogle({ sendUsage = true }: { sendUsage?: boolean } = {}): Promise<void> {
  if (sendUsage && current) flushBeforeSignOut();
  set(null);
  try {
    if (isHostedPanel()) await bridgeRequest("session.signOut");
    else await local.signOut();
  } catch {
    // Signed out here anyway: the panel shows the sign-in screen.
  }
}
