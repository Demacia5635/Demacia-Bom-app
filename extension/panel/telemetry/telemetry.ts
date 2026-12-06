/**
 * Records the extension's Onshape footprint for the website's unlisted /tele
 * page: every Onshape request is counted by kind and grouped into operations
 * ("Refresh BOM", "Publish BOM", ...). Requests made outside an operation
 * (mostly table images loading) are summed into periodic "Image loads" /
 * "Other" entries. Events are sent to our server in small batches.
 *
 * Telemetry never breaks the panel: every failure here is swallowed.
 */
import { toEnglish } from "../i18n/texts";
import { apiUrl } from "../../../src/util/backendHost";
import { authHeader } from "../../../shared/util/api/ApiService";
import { isFirefox, telemetryAllowedNow } from "./telemetryConsent";
import { isHostedPanel, shellWelcome } from "../../common/bridge/client";

type OnshapeCallKind =
  | "bom"
  | "metadataRead"
  | "metadataWrite"
  | "render"
  | "stl"
  | "parasolid"
  | "session"
  | "modelCheck"
  | "other";

/** What one Onshape request is, from its method and path. */
function classifyOnshapeCall(method: string, pathOrUrl: string): OnshapeCallKind {
  const path = pathOrUrl.replace(/^https?:\/\/[^/]+/, "");
  if (/\/shadedviews|\/thumbnails\//.test(path)) return "render";
  if (/\/stl(\?|$)/.test(path)) return "stl";
  if (/\/parasolid(\?|$)/.test(path)) return "parasolid";
  if (/\/bom(\?|$)/.test(path)) return "bom";
  if (/\/metadata\//.test(path)) return method.toUpperCase() === "GET" ? "metadataRead" : "metadataWrite";
  if (/\/users\/sessioninfo/.test(path)) return "session";
  if (/\/documents\/d\/[^/]+\/w\/[^/]+\/elements(\?|$)/.test(path)) return "modelCheck";
  return "other";
}

interface TelemetryEventData {
  at: string;
  user: string;
  action: string;
  assembly: string;
  documentID: string;
  elementID: string;
  counts: Partial<Record<OnshapeCallKind, number>>;
  failed: number;
  durationMs: number;
  ok: boolean;
  error: string;
  version: string;
  /** The installed extension's version (the hosted panel's `version` is its own release). */
  shell?: string;
  /** Why it failed, as a short stable code (errorCodeOf); absent on success. */
  errorCode?: string;
  /** How many items it handled (Publish: the top assembly + each distinct sub-assembly and part). */
  items?: number;
  /** Non-fatal problems in a successful operation (e.g. a thumbnail that failed). */
  problems?: number;
  browser: "chrome" | "firefox";
}

/** What an operation tells telemetry about itself (reportOperation). */
interface OperationReport {
  /** It failed without throwing (e.g. Publish stopped and showed a message). */
  failed?: boolean;
  errorCode?: string;
  error?: string;
  items?: number;
  problems?: number;
}

interface Operation {
  action: string;
  assembly: string;
  documentID: string;
  elementID: string;
  counts: Partial<Record<OnshapeCallKind, number>>;
  failed: number;
  startedAt: number;
  report: OperationReport;
}

const FLUSH_INTERVAL_MS = 15_000;
const MAX_BATCH = 100;

let user = "";
let currentAssembly = { name: "", documentID: "", elementID: "" };
/**
 * Operations still running, oldest first. Operations can overlap (e.g. "Check
 * for model changes" during a Refresh) and the browser can't tell which one a
 * request belongs to, so a request is counted into the newest one still
 * running. A finished operation never collects more requests.
 */
const active: Operation[] = [];
/** Requests outside an operation, summed until the next flush. */
let ambient: Operation | null = null;
const queue: TelemetryEventData[] = [];

/** The installed extension's version: the shell's (from its welcome) or the manifest's. */
function shellVersion(): string {
  if (isHostedPanel()) return shellWelcome()?.shellVersion ?? "";
  try {
    return chrome.runtime.getManifest().version;
  } catch {
    return "";
  }
}

/**
 * What's running: the hosted panel's own release (6.1.1: it changes with the
 * website while the shell stays 6.0.0), else the extension's version.
 */
function version(): string {
  return (isHostedPanel() && (import.meta.env.VITE_PANEL_RELEASE as string | undefined)) || shellVersion();
}

/**
 * Whether usage may be sent to our server, from the Onshape-team check
 * (teamCheck.ts): held until it's known, sent for a member, dropped for
 * someone outside the team (no server calls at all then).
 */
let access: "unknown" | "member" | "blocked" = "unknown";
export function setTelemetryAccess(next: "member" | "blocked"): void {
  access = next;
  if (next === "blocked") {
    queue.length = 0;
    ambient = null;
  }
}

/**
 * The Google account the queued events belong to: they're sent only with its
 * session (never without one, which the server refuses), and dropped when a
 * different account signs in.
 */
let queueAccount: string | null = null;

/** The panel's Google session changed (googleAuth.ts): the account's email, or null when signed out. */
export function setTelemetrySession(email: string | null): void {
  if (email === null) return; // kept until the next sign-in
  if (queueAccount !== null && queueAccount !== email) {
    queue.length = 0;
    ambient = null;
  }
  queueAccount = email;
  void flush(); // what was kept while signed out
}

/**
 * The user signs out: what's queued goes now, with the session that's still
 * valid (a keepalive request takes its headers right away), and the rest is
 * dropped, so nothing of this account goes out later under another one.
 */
export function flushBeforeSignOut(): void {
  void flush(true);
  queue.length = 0;
  ambient = null;
}

/** The Onshape account using the extension (from the sign-in check). */
export function setTelemetryUser(name: string): void {
  user = name;
}

/** The assembly the panel is showing, used to label operations and image loads. */
export function setTelemetryAssembly(name: string, documentID = "", elementID = ""): void {
  currentAssembly = { name, documentID, elementID };
  const current = active[active.length - 1];
  if (current) {
    current.assembly = name || current.assembly;
    current.documentID = documentID || current.documentID;
    current.elementID = elementID || current.elementID;
  }
}

function newOperation(action: string): Operation {
  return {
    action,
    assembly: currentAssembly.name,
    documentID: currentAssembly.documentID,
    elementID: currentAssembly.elementID,
    counts: {},
    failed: 0,
    startedAt: Date.now(),
    report: {},
  };
}

/**
 * Tells the operation running now (the newest one) how it went: why it failed
 * when it didn't throw, how many items it handled, its non-fatal problems.
 */
export function reportOperation(report: OperationReport): void {
  const op = active[active.length - 1];
  if (op) op.report = { ...op.report, ...report };
}

/**
 * A short, stable code for an error (upper snake case), for the /tele page's
 * "most common errors": the server's own code when it sends one, else
 * HTTP_<status> / SERVER_UNREACHABLE; ONSHAPE_<status> / ONSHAPE_UNREACHABLE
 * for Onshape; EXTENSION_REFUSED for an Onshape request the extension's
 * allow-list refused; CANCELLED for a replaced load; EXTENSION_ERROR otherwise.
 */
export function errorCodeOf(err: unknown): string {
  const e = (err ?? {}) as { source?: unknown; onshapeStatus?: unknown; statusCode?: unknown; code?: unknown; cancelled?: unknown; name?: unknown };
  if (e.cancelled === true) return "CANCELLED";
  if (e.source === "onshape") {
    if (e.code === "NOT_ALLOWED") return "EXTENSION_REFUSED"; // the shell's allow-list, not the network
    return typeof e.onshapeStatus === "number" && e.onshapeStatus > 0 ? `ONSHAPE_${e.onshapeStatus}` : "ONSHAPE_UNREACHABLE";
  }
  if (typeof e.code === "string" && /^[A-Z][A-Z0-9_]*$/.test(e.code)) return e.code;
  if (typeof e.statusCode === "number" && e.statusCode > 0) return `HTTP_${e.statusCode}`;
  // fetchFromApi's error without a status, or a plain { message } from the server helpers: no answer.
  if (e.name === "ApiRequestError" || !(err instanceof Error)) return "SERVER_UNREACHABLE";
  return "EXTENSION_ERROR";
}

/** Counts one Onshape request (call it for every request, success or not). */
export function recordOnshapeCall(method: string, pathOrUrl: string, ok = true): void {
  try {
    const kind = classifyOnshapeCall(method, pathOrUrl);
    const op = active[active.length - 1] ?? (ambient ??= newOperation("Background"));
    op.counts[kind] = (op.counts[kind] ?? 0) + 1;
    if (!ok) op.failed += 1;
  } catch {
    /* never break the panel */
  }
}

function toEvent(op: Operation, ok: boolean, error: string, errorCode = ""): TelemetryEventData {
  const { items, problems } = op.report;
  return {
    at: new Date(op.startedAt).toISOString(),
    user,
    action: op.action,
    assembly: op.assembly,
    documentID: op.documentID,
    elementID: op.elementID,
    counts: { ...op.counts }, // a copy: the queued event must not change later
    failed: op.failed,
    durationMs: Date.now() - op.startedAt,
    ok,
    error,
    version: version(),
    // The installed extension (shell) version, so installs can still be told apart.
    shell: shellVersion().slice(0, 20),
    ...(errorCode ? { errorCode } : {}),
    ...(items !== undefined ? { items } : {}),
    ...(problems !== undefined ? { problems } : {}),
    browser: isFirefox() ? "firefox" : "chrome",
  };
}

/**
 * Runs `fn` as one named operation: Onshape requests made meanwhile are
 * counted into it, and one event is queued when it ends.
 */
export async function withOperation<T>(action: string, fn: () => Promise<T>): Promise<T> {
  const op = newOperation(action);
  active.push(op);
  let ok = true;
  let error = "";
  let errorCode = "";
  try {
    const result = await fn();
    if (result === null) ok = false; // loadTree / Publish return null on failure
    return result;
  } catch (err: any) {
    ok = false;
    error = String(err?.message || err);
    errorCode = errorCodeOf(err);
    throw err;
  } finally {
    active.splice(active.indexOf(op), 1);
    // A failure the operation reported itself (it showed a message instead of throwing).
    if (op.report.failed) ok = false;
    if (!ok) {
      error ||= String(op.report.error ?? "").slice(0, 500);
      errorCode ||= op.report.errorCode ?? "";
      // In English whatever language the panel shows, so /tele groups one failure under one text.
      error = toEnglish(error).slice(0, 500);
    }
    if (Object.keys(op.counts).length > 0 || !ok) queue.push(toEvent(op, ok, error, ok ? "" : errorCode));
    scheduleFlush();
  }
}

/** Moves the summed background requests into the queue as their own entries. */
function drainAmbient(): void {
  if (!ambient) return;
  const op = ambient;
  ambient = null;
  // Split images from the rest, so "Image loads" reads clearly on the page.
  const { render, ...rest } = op.counts;
  if (render) queue.push(toEvent({ ...op, action: "Image loads", counts: { render } }, true, ""));
  if (Object.keys(rest).length > 0) queue.push(toEvent({ ...op, action: "Other Onshape calls", counts: rest }, true, ""));
}

let flushTimer: ReturnType<typeof setTimeout> | null = null;
function scheduleFlush(): void {
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    void flush();
  }, FLUSH_INTERVAL_MS);
}

/** Sends queued events to the server. `keepalive` lets it finish while the panel closes. */
export async function flush(keepalive = false): Promise<void> {
  // Sending now: a timed send still waiting would only repeat it.
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  // Not known yet to be in Demacia's Onshape team: kept (and dropped if not).
  if (access !== "member") {
    if (access === "blocked") {
      queue.length = 0;
      ambient = null;
    }
    return;
  }
  drainAmbient();
  if (queue.length === 0) return;
  // Firefox: only once the user allowed usage statistics (telemetryConsent.ts).
  if (!telemetryAllowedNow()) {
    queue.length = 0;
    return;
  }
  // Signed out: nothing is sent (the server refuses it) and nothing is
  // scheduled; the events wait for the next sign-in (setTelemetrySession).
  const auth = authHeader();
  if (!auth.Authorization) {
    if (queue.length > 1000) queue.splice(0, queue.length - 1000);
    return;
  }
  const batch = queue.splice(0, MAX_BATCH);
  let signInRequired = false;
  try {
    const res = await fetch(apiUrl("/telemetry/events"), {
      method: "POST",
      keepalive,
      headers: {
        "Content-Type": "application/json",
        "x-client-secret": import.meta.env.VITE_CLIENT_SECRET ?? "",
        ...auth,
      },
      body: JSON.stringify({ events: batch }),
    });
    signInRequired = res.status === 401 || res.status === 403;
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
  } catch {
    // Put them back for the next try (bounded, so a dead server can't grow it forever).
    if (!keepalive && queue.length < 1000) queue.unshift(...batch);
  }
  // A session the server no longer takes: wait for the next sign-in, no retries.
  if (queue.length > 0 && !keepalive && !signInRequired) scheduleFlush();
}

// Background requests (image loads) are flushed on the same timer.
setInterval(() => {
  if (ambient) void flush();
}, FLUSH_INTERVAL_MS);

// Send what's left when the panel closes.
addEventListener("pagehide", () => void flush(true));
