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
import { lowerFirst } from "../../i18n/texts";
import { ApiRequestError } from "../../../../shared/util/api/ApiService";
import { describeError } from "../../../../shared/util/api/friendlyError";
import { describePanelError, errorText, isOnshapeError, onshapeStatusOf } from "../../errors/panelError";
import { tPublish as t } from "../../i18n/texts/publish";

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

/** "Press Publish BOM again to retry." (in the language now). */
const retry = () => t("retry");

/**
 * The server's refusals that say what happened and what to do: in the shared
 * words (describeError, in the language shown, naming the other part or
 * assembly); an older server's own message when there are none.
 */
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
    if (code === "RATE_LIMITED" || status === 429) return said(t("onshapeRateLimited"), t("waitThen", { retry: lowerFirst(retry()) }));
    if (status === 0) return said(t("onshapeUnreachable"), t("checkConnectionThen", { retry: lowerFirst(retry()) }));
    if (status === 401 || status === 403)
      return said(t("onshapeRefused"), t("onshapeRefusedNext"));
    if (status === 404)
      return said(t("onshapeNotFound"), t("refreshBomThen"));
    return unexpected();
  }

  const e = (err ?? {}) as { message?: unknown; statusCode?: unknown; code?: unknown };
  const status = typeof e.statusCode === "number" ? e.statusCode : 0;
  const code = typeof e.code === "string" ? e.code : "";
  const message = typeof e.message === "string" ? e.message : "";

  if (status === 409) {
    const refusal = REFUSALS.find(([c, wording]) => code === c || wording.test(message));
    if (refusal && message) {
      const d = describeError(err);
      return said(d.expected && d.message ? d.message : message);
    }
    if (!code || code === "CONFLICT") return said(t("savedSameMoment"), retry());
  }
  if (code === "PART_TYPE_NEEDS_SIGN_IN") return said(t("partTypeNeedsSignIn"), t("partTypeNeedsSignInNext"));
  if (code === "BAD_PART_TYPE") return said(t("badPartType"), t("refreshBomThen"));
  if (status === 404) return said(t("serverNotFound"), t("refreshBomThen"));
  if (status === 0 && !(err instanceof Error && !(err instanceof ApiRequestError)) && code !== "NOT_JSON" && code !== "NO_SECRET") {
    // A request to our server that never got an answer (ApiRequestError, or
    // the older plain object, without a status); any other Error is the panel's own.
    return said(t("serverUnreachable"), t("checkConnectionWaitThen", { retry: lowerFirst(retry()) }));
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
export { lowerFirst };
