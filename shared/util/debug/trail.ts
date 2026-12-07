/**
 * The last steps before a problem, for the "Details" of an unexpected error
 * (shared/components/ErrorDetails.tsx): page changes, server requests, button
 * clicks and earlier errors, newest last. Kept in memory only (at most
 * TRAIL_SIZE steps): never stored, never sent. People copy or screenshot it
 * themselves, from the error box.
 *
 * Privacy: only shapes and labels. Addresses lose their query and every part
 * that looks like an id, a number, a file or an email (":id"); a button gives
 * its own label (never typed text), with long numbers and emails removed;
 * links give where they go, not their text; errors give their kind and code,
 * never their message. Website and extension panel alike: no React here.
 */

export type StepKind = "page" | "api" | "click" | "error";

export interface TrailStep {
  /** When (Date.now()). */
  at: number;
  kind: StepKind;
  /** What, already cleaned ("#/bom/:id", "PUT /db/parts/:id · 500 · 212 ms · ref 3f2a9c1e", "Save"). */
  text: string;
}

export const TRAIL_SIZE = 30;

let steps: TrailStep[] = [];

/** Adds a step (the oldest goes when there are TRAIL_SIZE). */
export function recordStep(kind: StepKind, text: string, at = Date.now()): void {
  const last = steps[steps.length - 1];
  // The same page twice in a row (a re-render, a redirect to itself): once.
  if (last && last.kind === kind && last.text === text && kind === "page") return;
  steps = [...steps.slice(-(TRAIL_SIZE - 1)), { at, kind, text }];
}

/** The steps now, oldest first (a copy). */
export const trailSteps = (): TrailStep[] => [...steps];

/** Empties the trail (tests). */
export function clearTrail(): void {
  steps = [];
  versions.clear();
}

/** A part of an address that may name a record, a file, a person or a Drive item. */
function isIdLike(segment: string): boolean {
  if (!segment) return false;
  if (/\d/.test(segment)) return true; // catalog numbers, Mongo ids, Drive ids, dates
  if (/[@%.~:+=]/.test(segment)) return true; // emails, encoded text, file names
  if (segment.length > 24) return true;
  // A long mixed-case run (a token or Drive id without digits), not a word like "workOrders".
  if (segment.length >= 16 && /[a-z]/.test(segment) && /[A-Z].*[A-Z].*[A-Z]/.test(segment)) return true;
  return false;
}

/**
 * An address's shape: no query or fragment-query, each id-like part ":id"
 * ("#/bom/2603-1000?tab=x" → "#/bom/:id", "/db/parts/66f…/file" → "/db/parts/:id/file").
 */
export function routeShape(address: string): string {
  const [path] = String(address ?? "").split("?");
  const hash = path.startsWith("#") ? "#" : "";
  const shaped = path
    .slice(hash.length)
    .split("/")
    .map((s) => (isIdLike(s) ? ":id" : s))
    .join("/");
  return `${hash}${shaped}`.slice(0, 80);
}

/** A page change (the route shown; its shape is kept). */
export function recordPage(route: string): void {
  recordStep("page", routeShape(route));
}

/**
 * A server request that ended: "GET /db/parts/:id · 200 · 84 ms"; a failed one
 * adds its reply's ref. `status` 0 or undefined: no answer.
 */
export function recordApi(method: string, endpoint: string, status: number | undefined, ms: number, ref?: string): void {
  const parts = [`${(method || "GET").toUpperCase()} ${routeShape(endpoint)}`, status ? String(status) : "no answer", `${Math.max(0, Math.round(ms))} ms`];
  if (ref) parts.push(`ref ${ref.slice(0, 8)}`);
  recordStep("api", parts.join(" · "));
}

/** An error people saw or that broke a page: its kind and code only ("TypeError", "500 INTERNAL"). */
const recordedErrors = new WeakSet<object>();
export function recordError(kind: string, err?: unknown): void {
  // The same error shown again (a box drawn twice): once.
  if (err && typeof err === "object") {
    if (recordedErrors.has(err)) return;
    recordedErrors.add(err);
  }
  recordStep("error", kind.replace(/[^\w .:/-]/g, "").slice(0, 60) || "Error");
}

/** A label as it's kept: one line, no emails or long numbers, at most 40 characters. */
export function cleanLabel(label: string): string {
  const one = label.replace(/\s+/g, " ").trim();
  if (!one) return "";
  return one
    .replace(/\S+@\S+/g, "…")
    .replace(/\d{3,}/g, "#")
    .slice(0, 40);
}

const CLICKABLE = 'button, [role="button"], [role="tab"], [role="menuitem"], [role="switch"], [role="option"], summary, a[href]';

/**
 * What a click was on, or null (not a button or link, or inside
 * [data-trail="off"]). `data-trail-label` names a button whose text may be
 * personal (a person's name); otherwise its aria-label, else its text.
 */
export function clickStep(target: EventTarget | null): string | null {
  const start = target as Element | null;
  if (!start || typeof start.closest !== "function") return null;
  const el = start.closest(CLICKABLE);
  if (!el || el.closest('[data-trail="off"]')) return null;
  const own = el.getAttribute("data-trail-label");
  if (own) return cleanLabel(own);
  if (el.tagName === "A") {
    const href = el.getAttribute("href") ?? "";
    return href.startsWith("#") ? `link ${routeShape(href)}` : "link (another site)";
  }
  const label = cleanLabel(el.getAttribute("aria-label") || el.textContent || "");
  return label ? `"${label}"` : `(${el.getAttribute("role") || el.tagName.toLowerCase()} without a label)`;
}

/**
 * Starts recording clicks on buttons and links, and errors nobody caught,
 * on this page; returns a function that stops. Call once (the website's
 * MainLayout, the panel's start).
 */
export function startTrail(target: Window | null = typeof window === "undefined" ? null : window): () => void {
  if (!target) return () => {};
  const onClick = (e: Event) => {
    const step = clickStep(e.target);
    if (step) recordStep("click", step);
  };
  const onError = (e: ErrorEvent) => recordError(`uncaught ${errorKind(e.error)}`, e.error);
  const onRejection = (e: PromiseRejectionEvent) => recordError(`unhandled ${errorKind(e.reason)}`, e.reason);
  target.addEventListener("click", onClick, true);
  target.addEventListener("error", onError);
  target.addEventListener("unhandledrejection", onRejection);
  return () => {
    target.removeEventListener("click", onClick, true);
    target.removeEventListener("error", onError);
    target.removeEventListener("unhandledrejection", onRejection);
  };
}

/** An error's kind: its name ("TypeError"), never its message. */
export function errorKind(err: unknown): string {
  const name = (err as { name?: unknown } | null)?.name;
  return typeof name === "string" && name ? name : typeof err;
}

// ---- The versions shown in the details.

export type VersionOf = "website" | "panel" | "extension" | "server";
const versions = new Map<VersionOf, string>();

/** The version of a part of the app, when it's known (only plain version numbers are kept). */
export function setDebugVersion(of: VersionOf, version: unknown): void {
  if (typeof version === "string" && /^\d+(\.\d+){0,3}([-+][\w.]+)?$/.test(version.trim())) versions.set(of, version.trim());
}

// ---- The details text.

/** "Chrome 131 · Windows" from the browser's own description (no full user agent). */
export function browserSummary(ua: string = typeof navigator === "undefined" ? "" : navigator.userAgent): string {
  const browser =
    /Edg\/(\d+)/.exec(ua) ? `Edge ${/Edg\/(\d+)/.exec(ua)![1]}` :
    /OPR\/(\d+)/.exec(ua) ? `Opera ${/OPR\/(\d+)/.exec(ua)![1]}` :
    /Firefox\/(\d+)/.exec(ua) ? `Firefox ${/Firefox\/(\d+)/.exec(ua)![1]}` :
    /Chrome\/(\d+)/.exec(ua) ? `Chrome ${/Chrome\/(\d+)/.exec(ua)![1]}` :
    /Version\/(\d+).*Safari/.exec(ua) ? `Safari ${/Version\/(\d+).*Safari/.exec(ua)![1]}` :
    "another browser";
  const os =
    /Windows/.test(ua) ? "Windows" :
    /Android/.test(ua) ? "Android" :
    /iPhone|iPad|iPod/.test(ua) ? "iOS" :
    /Mac OS X/.test(ua) ? "macOS" :
    /CrOS/.test(ua) ? "ChromeOS" :
    /Linux/.test(ua) ? "Linux" :
    "another system";
  return `${browser} · ${os}`;
}

const pad = (n: number) => String(n).padStart(2, "0");
/** "2026-12-08 14:03:12" in the person's own time zone. */
function localTime(at: number): string {
  const d = new Date(at);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** "-12.3 s" before the error ("-2 min 5 s" from a minute on). */
function before(ms: number): string {
  const s = Math.max(0, ms) / 1000;
  if (s < 60) return `-${s.toFixed(1)} s`;
  return `-${Math.floor(s / 60)} min ${Math.round(s % 60)} s`;
}

export interface DetailsInput {
  /** When the error was shown. */
  at: number;
  /** The error's technical line (describeError's detail: status, code, what, page, ref). */
  technical?: string;
  /** The trail at that moment (trailSteps()). */
  steps: TrailStep[];
  /** The language shown ("en" / "he"). */
  language?: string;
  /** The page; defaults to the address shown, as a shape. */
  page?: string;
  /** The window's size; defaults to this window's. */
  windowSize?: string;
  /** The browser; defaults to browserSummary(). */
  browser?: string;
}

/**
 * The details as plain English text (for the admin; copied or screenshotted):
 * time, versions, language, page, browser, window, the error's technical line,
 * then the steps before it.
 */
export function debugDetails(input: DetailsInput): string {
  const page = input.page ?? (typeof location === "undefined" ? "" : routeShape(location.hash || location.pathname || ""));
  const size =
    input.windowSize ??
    (typeof window === "undefined" ? "" : `${window.innerWidth}×${window.innerHeight}${window.devicePixelRatio && window.devicePixelRatio !== 1 ? ` @${window.devicePixelRatio}x` : ""}`);
  const order: VersionOf[] = ["website", "panel", "extension", "server"];
  const shown = order.filter((v) => versions.has(v)).map((v) => `${v[0].toUpperCase()}${v.slice(1)} ${versions.get(v)}`);
  const lines = [
    `Time: ${localTime(input.at)} (UTC${tzOffset(input.at)})`,
    `Versions: ${shown.join(" · ") || "unknown"}`,
    input.language ? `Language: ${input.language}` : "",
    page ? `Page: ${page}` : "",
    `Browser: ${input.browser ?? browserSummary()}${size ? ` · window ${size}` : ""}`,
    input.technical ? `Error: ${input.technical}` : "",
    "",
    input.steps.length ? `Before it (last ${input.steps.length}, oldest first):` : "Before it: nothing recorded.",
    ...input.steps.map((s) => `${before(input.at - s.at).padStart(12)}  ${s.kind.padEnd(5)}  ${s.text}`),
  ];
  return lines.filter((l, i) => l !== "" || i === 6).join("\n");
}

/** "+02:00" for the person's time zone at that moment. */
function tzOffset(at: number): string {
  const minutes = -new Date(at).getTimezoneOffset();
  const sign = minutes < 0 ? "-" : "+";
  const m = Math.abs(minutes);
  return `${sign}${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}
