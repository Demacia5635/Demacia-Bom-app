/**
 * Turns an error thrown while publishing into plain words: what likely went
 * wrong and what to do next. Errors come from the BOM server (ApiService:
 * ApiRequestError, no status = never reached it) or from Onshape
 * (onshapeDirect: `source: "onshape"`, `onshapeStatus` 0 = never reached it).
 *
 * 6.1.5 (the user's request): the expected ones say what to do, with no raw
 * details; anything else is "Something went wrong. Take a screenshot of this
 * and send it to <admin>." with a technical line (panelError.ts).
 */
import { ApiRequestError } from "../../../../shared/util/api/ApiService";
import { describePanelError, errorText, isOnshapeError, onshapeStatusOf } from "../../errors/panelError";

interface PublishErrorExplanation {
  /** True when it says what to do; false: "Something went wrong…". */
  expected: boolean;
  /** The likely cause, as a sentence (for an unexpected one: "Something went wrong…"). */
  cause: string;
  /** What the user should do next, as a sentence ("" when the cause says it). */
  next: string;
  /** The technical line ("" for an expected one). */
  detail: string;
}

const RETRY = "Press Publish BOM again to retry.";

/** The server's refusals whose own message says what happened and that nothing was saved. */
const REFUSALS: [code: string, wording: RegExp][] = [
  ["ASSEMBLY_PUBLISHED_ELSEWHERE", /already published from another/i],
  ["CATALOG_NUMBER_TAKEN", /catalog number .* already used/i],
  ["ASSEMBLY_NAME_TAKEN", /give them catalog numbers/i],
];

const said = (cause: string, next = ""): PublishErrorExplanation => ({ expected: true, cause, next, detail: "" });

/** `action` and `item` go into the technical line of an unexpected error. */
export function explainPublishError(err: unknown, action = "Publish", item?: string): PublishErrorExplanation {
  const unexpected = (): PublishErrorExplanation => {
    const d = describePanelError(err, action, item);
    return d.expected ? said(d.message) : { expected: false, cause: d.message, next: "", detail: d.detail };
  };

  if (isOnshapeError(err)) {
    const { status, code } = onshapeStatusOf(err);
    if (code === "NOT_ALLOWED") return unexpected();
    if (code === "RATE_LIMITED" || status === 429) return said("Onshape is limiting how many requests we send.", `Wait a minute, then ${lowerFirst(RETRY)}`);
    if (status === 0) return said("Onshape could not be reached.", `Check your internet connection, then ${lowerFirst(RETRY)}`);
    if (status === 401 || status === 403)
      return said(
        "Onshape refused the request (no permission).",
        "Make sure you are signed in to Onshape in this browser and can edit this document, then publish again."
      );
    if (status === 404)
      return said("Onshape could not find an item: it may have been deleted, moved or changed since the BOM was loaded.", "Press Refresh BOM, then publish again.");
    return unexpected();
  }

  const e = (err ?? {}) as { message?: unknown; statusCode?: unknown; code?: unknown };
  const status = typeof e.statusCode === "number" ? e.statusCode : 0;
  const code = typeof e.code === "string" ? e.code : "";
  const message = typeof e.message === "string" ? e.message : "";

  if (status === 409) {
    const refusal = REFUSALS.find(([c, wording]) => code === c || wording.test(message));
    if (refusal && message) return said(message);
    if (!code || code === "CONFLICT") return said("Someone else saved the same item at the same moment.", RETRY);
  }
  if (status === 404) return said("The BOM server could not find a saved record.", "Press Refresh BOM, then publish again.");
  if (status === 0 && !(err instanceof Error && !(err instanceof ApiRequestError)) && code !== "NOT_JSON" && code !== "NO_SECRET") {
    // A request to our server that never got an answer (ApiRequestError, or
    // the older plain object, without a status); any other Error is the panel's own.
    return said("The BOM server could not be reached (you may be offline, or it may be starting up).", `Check your internet connection, wait a few seconds, then ${lowerFirst(RETRY)}`);
  }
  return unexpected();
}

/** One string: cause and next step; an unexpected one with its technical line (shown by ErrorLines). */
export function describePublishError(err: unknown, action?: string, item?: string): string {
  const x = explainPublishError(err, action, item);
  const words = [x.cause, x.next].filter(Boolean).join(" ");
  return errorText({ expected: x.expected, message: words, detail: x.detail });
}

/** "Saving the assembly" -> "saving the assembly", to use mid-sentence. */
export const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
