/**
 * What the audit log and events need to know about the request they're
 * written in, without passing it through every call: whether the session
 * came through the team's shared account (actedVia). Set by attachSession
 * (services/auth/session.ts) for the rest of the request.
 */
import { AsyncLocalStorage } from "node:async_hooks";

interface RequestContext {
    /** "shared account" when the signed-in member picked their name on the team's shared Google account. */
    actedVia?: string;
}

const storage = new AsyncLocalStorage<RequestContext>();

/** Runs the rest of the request with this context. */
export function runWithContext(context: RequestContext, next: () => void): void {
    storage.run(context, next);
}

/** The current request's actedVia, if any. */
export function actedViaNow(): string | undefined {
    return storage.getStore()?.actedVia;
}
