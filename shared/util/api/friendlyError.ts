/**
 * What to tell people when something fails, in plain words (website and
 * extension panel alike). Expected problems (sign in, no access, not found,
 * a value the server refused, the server restarting) keep the server's own
 * message, which is written for people. Anything else is unexpected: "Something
 * went wrong. Take a screenshot of this and send it to <admin>.", with a small
 * technical line (status / code, what was being done, the page, the request's
 * id) so the screenshot is useful. Never a stack trace, token or URL query.
 *
 * The app's own words follow the language picked (shared/i18n), read when the
 * message is made; the server's messages and the technical line stay as they are.
 */
import { ApiRequestError, fetchFromApi } from "./ApiService";
import { strings } from "./api.strings";
import { isolate } from "../../i18n/language";
import { errorKind, recordError, setDebugVersion } from "../debug/trail";

const { t } = strings;

/** Used when the server doesn't name its admin (ADMIN_NAME) or can't be reached (English; Hebrew from api.strings.ts). */
export const ADMIN_NAME_FALLBACK = "the team's admin";

/** Where the last name the server gave is kept, so it's known before GET /api answers. */
const ADMIN_NAME_KEY = "adminName";

/** A name is letters (any language), spaces and . ' - only; anything else isn't shown. */
const NAME = /^[\p{L}\p{M}][\p{L}\p{M} .'-]*$/u;
const clean = (name: unknown): string | null => {
  if (typeof name !== "string") return null;
  const n = name.trim().replace(/\s+/g, " ");
  return n && n.length <= 60 && NAME.test(n) ? n : null;
};
function storedName(): string | null {
  try {
    return clean(localStorage.getItem(ADMIN_NAME_KEY));
  } catch {
    return null; // no storage (a test, a blocked one)
  }
}

let adminNameValue: string | null | undefined;
let adminNameLoading: Promise<string> | null = null;

/**
 * Who to send a screenshot to: the server's ADMIN_NAME (as loaded, or as kept
 * from an earlier visit), else "the team's admin". Synchronous.
 */
export function adminName(): string {
  if (adminNameValue === undefined) adminNameValue = storedName();
  return adminNameValue || t("adminFallback");
}

/** Sets the admin's name and keeps it for next time (loadAdminName does it; a test may too). */
export function setAdminName(name: string | null | undefined): void {
  adminNameValue = clean(name);
  try {
    if (adminNameValue) localStorage.setItem(ADMIN_NAME_KEY, adminNameValue);
    else localStorage.removeItem(ADMIN_NAME_KEY);
  } catch {
    /* not kept */
  }
}

/**
 * Reads the admin's name from GET /api (`adminName`) once; resolves to
 * adminName() either way. The server's answer always wins (no field, or not a
 * name: the fallback); the kept name is used only when the server can't be reached.
 */
export function loadAdminName(): Promise<string> {
  if (!adminNameLoading) {
    adminNameLoading = fetchFromApi<{ adminName?: unknown; issuesFolderUrl?: unknown; version?: unknown }>("/")
      .then((info) => {
        setDebugVersion("server", info?.version);
        setAdminName(clean(info?.adminName));
        setIssuesFolderUrl(cleanUrl(info?.issuesFolderUrl));
        return adminName();
      })
      .catch(() => adminName());
  }
  return adminNameLoading;
}

/** Where the last issues-folder link the server gave is kept (like the admin's name). */
const ISSUES_URL_KEY = "issuesFolderUrl";

/** Only an https link, of a sensible length, is used. */
const cleanUrl = (url: unknown): string | null => {
  if (typeof url !== "string") return null;
  const u = url.trim();
  if (!u || u.length > 500) return null;
  try {
    return new URL(u).protocol === "https:" ? u : null;
  } catch {
    return null;
  }
};

let issuesUrlValue: string | null | undefined;
const issuesUrlListeners = new Set<() => void>();

/**
 * The shared folder for screenshots of problems (the server's ISSUES_FOLDER_URL,
 * from GET /api with the admin's name), or null when there is none: the
 * unexpected-error text then links to it (shared/components/ErrorMessage.tsx).
 */
export function issuesFolderUrl(): string | null {
  if (issuesUrlValue === undefined) {
    try {
      issuesUrlValue = cleanUrl(localStorage.getItem(ISSUES_URL_KEY));
    } catch {
      issuesUrlValue = null;
    }
  }
  return issuesUrlValue;
}

/** Sets the issues folder's link and keeps it for next time (loadAdminName does it; a test or the preview page may too). */
export function setIssuesFolderUrl(url: string | null | undefined): void {
  issuesUrlValue = cleanUrl(url);
  try {
    if (issuesUrlValue) localStorage.setItem(ISSUES_URL_KEY, issuesUrlValue);
    else localStorage.removeItem(ISSUES_URL_KEY);
  } catch {
    /* not kept */
  }
  issuesUrlListeners.forEach((fn) => fn());
}

/** Tells `fn` when the issues folder's link changes (for useSyncExternalStore). */
export function subscribeIssuesFolderUrl(fn: () => void): () => void {
  issuesUrlListeners.add(fn);
  return () => issuesUrlListeners.delete(fn);
}

/** The plain-words message for an unexpected problem. */
export function unexpectedMessage(): string {
  return t("unexpected", { name: adminName() });
}

export interface ErrorDescription {
  /** True when the message says what to do (sign in, try again, fix a value). */
  expected: boolean;
  /** What to show, in plain words. */
  message: string;
  /** The small technical line ("500 INTERNAL · Saving a part · #/bom/1 · ref 3f2a9c1e"); "" for expected problems. */
  detail: string;
}

/** Server codes whose message says what to do (besides 401 / 403 / 404 / 429). */
const EXPECTED_CODES = new Set([
  "MEASURED_IN_ONSHAPE",
  "CATALOG_NUMBER_TAKEN",
  "ASSEMBLY_NAME_TAKEN",
  "ASSEMBLY_PUBLISHED_ELSEWHERE",
  "PART_IN_USE",
  "FILE_IN_USE",
  "WORK_ORDER_DELETED",
  "CONFLICT",
  // The G-code processor's own words (#59), e.g. an unknown tool.
  "PROCESS_FAILED",
]);
/** The server is restarting or waking up (503), or didn't answer at all. */
/** Made by this app when a reply isn't what it should be: always unexpected, whatever the status (its message names the endpoint). */
const ALWAYS_UNEXPECTED_CODES = new Set(["NOT_JSON"]);
const SERVER_BUSY_CODES = new Set(["DEPLOYING", "STARTING", "DB_UNAVAILABLE", "NO_ANSWER"]);
/** A page's code that can't be loaded any more (a deploy replaced it). */
const STALE_CHUNK = /dynamically imported module|Importing a module script failed|error loading dynamically imported|ChunkLoadError/i;

/** The longest G-code processor message shown (#59): it can quote a long line of the file. */
const PROCESS_MESSAGE_MAX = 300;
const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);

/** The page, without a query (which could hold anything). */
function currentPage(): string {
  if (typeof location === "undefined") return "";
  return (location.hash || location.pathname || "").split("?")[0].slice(0, 80);
}

/** Extra parts of the technical line. */
export interface ErrorContext {
  /** Which item it was about (e.g. a catalog number). */
  item?: string;
  /** The page; defaults to the address shown, without its query. */
  page?: string;
  /** The app's version (e.g. the panel's "6.1.5"). */
  version?: string;
}

/** The server is starting / being updated / without its database, or didn't answer. */
function busyMessage(code: string): string {
  if (code === "DB_UNAVAILABLE") return t("dbUnavailable");
  if (code === "NO_ANSWER") return typeof navigator !== "undefined" && navigator.onLine === false ? t("offline") : t("noAnswer");
  return t("serverBusy");
}

/**
 * Our own words (in the language shown) for a problem the server answered
 * with its code: people can act on them, and they name no ids or codes. Null
 * for a reply this doesn't know, and for an error the app made itself (no
 * code: its message is already ours). The server's English message is kept
 * only where it says something these can't (a 400 naming a field).
 */
function serverWords(err: ApiRequestError): string | null {
  const code = err.code;
  if (!code) return null;
  const about = err.about ?? {};
  const name = about.name ? isolate(about.name) : "";
  switch (code) {
    case "SIGN_IN_REQUIRED":
    case "UNAUTHORIZED":
      return t("signIn");
    case "NAME_REQUIRED":
      return t("nameRequired");
    case "BAD_CREDENTIAL":
      return t("badCredential");
    case "NOT_ALLOWED":
      return t("notAllowed", { admin: adminName() });
    case "ADMIN_ONLY":
      return t("adminOnly");
    case "FILE_CHANGE_NEEDS_SIGN_IN":
    case "FILE_DELETE_NEEDS_SIGN_IN":
      return t("fileNeedsSignIn");
    case "MEASURED_IN_ONSHAPE":
      return t("measuredInOnshape");
    case "CATALOG_NUMBER_TAKEN":
      if (name && about.catalogNumber) {
        const vars = { number: isolate(about.catalogNumber), other: name };
        return about.kind === "bom" ? t("catalogTakenByAssembly", vars) : t("catalogTakenByPart", vars);
      }
      // An older server: an assembly's clash named only the other assembly.
      if (name) return t("catalogTakenByAssemblyUnnumbered", { other: name });
      return t("catalogTaken");
    case "ASSEMBLY_NAME_TAKEN":
      return name ? t("assemblyNameTaken", { name }) : null;
    case "ASSEMBLY_PUBLISHED_ELSEWHERE":
      return name ? t("publishedElsewhere", { name }) : null;
    case "PART_IN_USE":
      return t("partInUse");
    case "FILE_IN_USE":
      return name ? t("fileInUse", { name }) : t("fileInUseUnnamed");
    case "WORK_ORDER_DELETED":
      return about.deletionState === "pending" ? t("workOrderDeletePending", { admin: adminName() }) : t("workOrderDeleted", { admin: adminName() });
    case "FORBIDDEN":
      return t("noAccess", { admin: adminName() });
    case "NOT_FOUND":
      return t("notFound");
    case "TOO_LARGE":
      return t("tooLarge");
    case "UNSUPPORTED_TYPE":
      return t("wrongFileType");
    case "TOO_MANY_REQUESTS":
      return t("tooMany");
    case "CONFLICT":
      return t("conflict");
    case "TEXT_TOO_LONG":
      return about.max ? t("tooLong", { max: about.max }) : t("tooLongNoMax");
    case "NOT_EDITABLE_ON_WEBSITE":
      return t("notEditableOnWebsite");
    case "BAD_PRICE":
      return t("badPrice");
    case "BAD_COMMENTS":
      return t("badComments");
    case "PART_NOT_FOUND":
      return t("partNotFound");
    case "LINES_NOT_IN_BOM":
      return t("bomChanged");
    case "SERIALS_NOT_READY":
      return t("serialsNotReady");
    case "BAD_SERIAL":
      return t("badSerial");
    case "FILES_NOT_CONFIGURED":
      return t("filesNotConfigured");
    case "UPLOADS_BUSY":
      return t("uploadsBusy");
    case "TOO_MANY_UPLOADS":
      return t("tooManyUploads");
    case "FILE_TOO_BIG":
      return t("fileTooBig");
    case "PART_NOT_IN_WORK_ORDER":
      return t("partNotInWorkOrder");
    case "NOT_A_MADE_PART":
      return t("notAMadePart");
    case "TOO_MANY_FILES":
      return t("tooManyFiles");
    case "EMPTY_FILE":
      return t("emptyFile");
    case "BAD_FILE_TYPE":
      return t("badFileType");
    case "FILE_REMOVED":
      return t("fileRemoved");
    case "TOO_MANY_DOWNLOADS":
      return t("tooManyDownloads");
    case "DRIVE_FAILED":
      return t("driveFailed");
    case "NOT_GCODE":
      return t("notGcode");
    case "FILE_NOT_CURRENT":
      return t("fileNotCurrent");
    case "ALREADY_PROCESSED":
      return t("alreadyProcessed");
    case "FILE_CHANGED":
      return t("fileChanged");
    default:
      return null;
  }
}

/**
 * A check of the app's own failed, with words for the user (e.g. "a part has
 * no material"): describeError shows its message as it is. A plain Error is
 * treated as a bug and its message is hidden.
 */
export class CheckFailed extends Error {
  override name = "CheckFailed";
}

/**
 * Plain words for a failure: our server's errors (ApiRequestError) and any
 * other thrown value (unexpected: its kind only, e.g. "TypeError"). `action`
 * says what was being done ("Saving a part"), for the technical line:
 * "<status> <code> · <action> · <item> · <page> · <version> · ref <id>".
 */
export function describeError(err: unknown, action = "", context: ErrorContext = {}): ErrorDescription {
  const where = [action, context.item, context.page ?? currentPage(), context.version];
  const e = err as { name?: unknown; message?: unknown } | null | undefined;
  const name = typeof e?.name === "string" ? e.name : "";
  const text = typeof e?.message === "string" ? e.message : typeof err === "string" ? err : "";

  // A string or a CheckFailed is the app's own message (e.g. a check before sending): shown as it is.
  if (typeof err === "string") return { expected: true, message: err, detail: "" };
  if (err instanceof CheckFailed) return { expected: true, message: err.message, detail: "" };
  if (name === "AbortError") return { expected: true, message: "", detail: "" };
  if (STALE_CHUNK.test(text)) return { expected: true, message: t("reload"), detail: "" };

  if (err instanceof ApiRequestError) {
    const status = err.statusCode;
    const code = err.code ?? "";
    if (SERVER_BUSY_CODES.has(code)) return { expected: true, message: busyMessage(code), detail: "" };
    const words = serverWords(err);
    if (words) return { expected: true, message: words, detail: "" };
    const expected =
      !ALWAYS_UNEXPECTED_CODES.has(code) &&
      (status === 401 || status === 403 || status === 404 || status === 429 ||
      EXPECTED_CODES.has(code) ||
      (status === 400 && !!err.fields && Object.keys(err.fields).length > 0));
    // The G-code processor's words quote a line of the user's file: cut a long one.
    if (expected && text && code === "PROCESS_FAILED") return { expected: true, message: clip(text, PROCESS_MESSAGE_MAX), detail: "" };
    if (expected && text) return { expected: true, message: text, detail: "" };
    const detail = [status ? `${status}${code ? ` ${code}` : ""}` : code, ...where, err.requestId ? `ref ${err.requestId.slice(0, 8)}` : ""];
    // For the details' trail: its status and code only.
    recordError([status, code].filter(Boolean).join(" ") || "no answer", err);
    return { expected: false, message: unexpectedMessage(), detail: detail.filter(Boolean).join(" · ") };
  }

  // Our own code failed (a TypeError, a PDF that couldn't be made…): its kind,
  // never its message or stack.
  recordError(errorKind(err), err);
  return { expected: false, message: unexpectedMessage(), detail: [name || "Error", ...where].filter(Boolean).join(" · ") };
}

/**
 * One line for a toast or a note: "<lead>: <server's words>" for an expected
 * problem, "<lead>. Something went wrong…" for an unexpected one (its
 * technical line is describeError(...).detail).
 */
export function errorSentence(lead: string, d: ErrorDescription): string {
  if (!d.message) return lead;
  return d.expected ? `${lead}: ${d.message}` : `${lead}. ${d.message}`;
}
