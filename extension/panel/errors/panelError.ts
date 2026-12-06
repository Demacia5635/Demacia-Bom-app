/**
 * Plain words for a failure in the panel (the user's request, 6.1.5): an
 * expected problem says what to do; anything else says "Something went wrong.
 * Take a screenshot of this and send it to <admin>." with a small technical
 * line (code · what was being done · the item · the panel version · the
 * server's request ref), never a raw message, stack, URL or token.
 *
 * Our server's errors and the panel's own go through the shared helper
 * (shared/util/api/friendlyError.ts, Web's); Onshape's are told apart here,
 * since only the panel talks to Onshape.
 */
import { ApiRequestError } from "../../../shared/util/api/ApiService";
import { describeError, unexpectedMessage, type ErrorDescription } from "../../../shared/util/api/friendlyError";
import { PANEL_RELEASE } from "../app/panelUpdate";

export type { ErrorDescription };

/** Starts the technical line inside a message string, so ErrorLines can show it small and muted. */
export const TECH_LINE = "​";

/** An error from Onshape (onshapeDirect.ts / the bridge). */
interface OnshapeShaped {
  source: "onshape";
  onshapeStatus?: unknown;
  code?: unknown;
}
export const isOnshapeError = (err: unknown): err is OnshapeShaped => (err as { source?: unknown } | null)?.source === "onshape";

/** Onshape's status (0 = it was never reached), and its code ("NOT_ALLOWED": the shell's allow-list refused it). */
export function onshapeStatusOf(err: OnshapeShaped): { status: number; code: string } {
  return {
    status: typeof err.onshapeStatus === "number" ? err.onshapeStatus : 0,
    code: typeof err.code === "string" ? err.code : "",
  };
}

const expected = (message: string): ErrorDescription => ({ expected: true, message, detail: "" });

/**
 * Plain words for any failure in the panel. `action` says what was being
 * done ("Publish all"), `item` which part (its catalog number, else name).
 */
export function describePanelError(err: unknown, action: string, item?: string): ErrorDescription {
  if (isOnshapeError(err)) {
    const { status, code } = onshapeStatusOf(err);
    if (code !== "NOT_ALLOWED") {
      if (status === 0 || code === "RATE_LIMITED" || status === 429) {
        return status === 0 && code !== "RATE_LIMITED"
          ? expected("Onshape could not be reached. Check your internet connection, then try again.")
          : expected("Onshape is limiting how many requests we send. Wait a minute, then try again.");
      }
      if (status === 401 || status === 403)
        return expected("Onshape refused the request (no permission). Make sure you're signed in to Onshape in this browser and can open this document.");
      if (status === 404) return expected("Onshape could not find an item: it may have been deleted, moved or changed since it was loaded. Refresh, then try again.");
    }
    const detail = [`Onshape ${code || status}`, action, item, PANEL_RELEASE].filter(Boolean).join(" · ");
    return { expected: false, message: unexpectedMessage(), detail };
  }
  // Our server refusing the panel's key: nothing the user can fix, so not their words.
  if (err instanceof ApiRequestError && (err.statusCode === 401 || err.statusCode === 403)) {
    const head = [err.statusCode, err.code].filter(Boolean).join(" ");
    const ref = err.requestId ? `ref ${err.requestId.slice(0, 8)}` : "";
    return { expected: false, message: unexpectedMessage(), detail: [head, action, item, PANEL_RELEASE, ref].filter(Boolean).join(" · ") };
  }
  return describeError(err, action, { item: item || undefined, page: "", version: PANEL_RELEASE || undefined });
}

/** One string: the message, then (for an unexpected problem) its technical line, marked for ErrorLines. */
export function errorText(d: ErrorDescription): string {
  return d.detail ? `${d.message}\n${TECH_LINE}${d.detail}` : d.message;
}

/** "<lead>: <what to do>" for an expected problem, "<lead>. Something went wrong…" (and its technical line) for an unexpected one. */
export function errorLine(lead: string, d: ErrorDescription): string {
  if (!d.message) return lead;
  return errorText({ ...d, message: d.expected ? `${lead}: ${d.message}` : `${lead}. ${d.message}` });
}
