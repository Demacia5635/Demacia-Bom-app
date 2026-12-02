/**
 * The hosted panel's side of the bridge (the website's /panel/, inside the
 * Chrome shell's iframe). It is the only way the hosted panel reaches
 * Onshape, its tab, notifications and the Google session: the shell does
 * those and enforces the allow-list.
 *
 * Bundled builds (Firefox, the extension's own panel) never use it:
 * isHostedPanel() is a build-time constant (Web's /panel/ target sets
 * VITE_PANEL_HOSTED = "1"), so this code is dropped from them.
 */
import { HELLO, PROTOCOL, SHELL_ORIGIN, WELCOME, type ErrorCode, type FetchReply, type PanelLocation, type Session, type Welcome } from "./protocol";

/** Built as the website's hosted panel (not the extension's bundled one). */
export const isHostedPanel = (): boolean => import.meta.env.VITE_PANEL_HOSTED === "1";

/** What this panel needs from the shell; a shell without one → "Please update the extension". */
export const PANEL_NEEDS = ["onshape", "image", "location", "notify", "session"];
/** The oldest shell protocol this panel works with. */
export const MIN_SHELL_PROTOCOL = 1;

const WELCOME_TIMEOUT_MS = 10_000;

export class BridgeRequestError extends Error {
  readonly code: ErrorCode | string;
  constructor(code: ErrorCode | string, message: string) {
    super(message);
    this.code = code;
  }
}

/**
 * Why the bridge can't be used: the shell is too old, it didn't answer, or
 * the page isn't inside the extension at all (opened directly).
 */
export type BridgeProblem = "update-needed" | "no-answer" | "not-in-extension";

interface Pending {
  resolve: (value: unknown) => void;
  reject: (err: unknown) => void;
  timer: ReturnType<typeof setTimeout>;
}

let port: MessagePort | null = null;
let welcome: Welcome | null = null;
let connecting: Promise<Welcome> | null = null;
let nextId = 1;
const pending = new Map<number, Pending>();
const locationListeners = new Set<(location: PanelLocation | null) => void>();
const sessionListeners = new Set<(session: Session | null) => void>();
let lastLocation: PanelLocation | null | undefined;

/** Whether this shell can serve this panel (its protocol and features). */
export function bridgeProblemWith(w: Pick<Welcome, "protocol" | "features">): BridgeProblem | null {
  if (typeof w.protocol !== "number" || w.protocol < MIN_SHELL_PROTOCOL) return "update-needed";
  const features = Array.isArray(w.features) ? w.features : [];
  return PANEL_NEEDS.every((f) => features.includes(f)) ? null : "update-needed";
}

/**
 * Says hello to the shell and waits for its welcome (with the private port).
 * Rejects with a BridgeProblem when the shell is too old or doesn't answer.
 */
export function connectBridge(): Promise<Welcome> {
  connecting ??= new Promise<Welcome>((resolve, reject) => {
    // Opened directly in a tab: there's no shell to talk to.
    if (window.parent === window) {
      reject("not-in-extension" satisfies BridgeProblem);
      return;
    }
    const timer = setTimeout(() => {
      window.removeEventListener("message", onWelcome);
      reject("no-answer" satisfies BridgeProblem);
    }, WELCOME_TIMEOUT_MS);
    function onWelcome(event: MessageEvent) {
      // Only from our extension (any website can frame this page and pretend
      // to be a shell), from the page that framed us, with the private port.
      if (!isShellWelcome(event)) return;
      window.removeEventListener("message", onWelcome);
      clearTimeout(timer);
      const w = event.data as Welcome;
      const problem = bridgeProblemWith(w);
      if (problem) {
        reject(problem);
        return;
      }
      welcome = w;
      port = event.ports[0];
      port.onmessage = onPortMessage;
      resolve(w);
    }
    window.addEventListener("message", onWelcome);
    // The shell's origin isn't known to the panel (an extension ID); the hello carries nothing secret.
    window.parent.postMessage({ type: HELLO, protocol: PROTOCOL, needs: PANEL_NEEDS }, "*");
  });
  return connecting;
}

/** A welcome from our extension's shell, the page that framed us, with the port. */
export function isShellWelcome(event: Pick<MessageEvent, "origin" | "source" | "data" | "ports">): boolean {
  return (
    event.origin === SHELL_ORIGIN &&
    event.source === window.parent &&
    event.data?.type === WELCOME &&
    event.ports.length > 0
  );
}

/** The shell's welcome once connected (shell version, browser, tab), else null. */
export const shellWelcome = (): Welcome | null => welcome;

function onPortMessage(event: MessageEvent) {
  const message = event.data as { id?: number; ok?: boolean; error?: { code: string; message: string }; type?: string };
  if (typeof message?.id === "number") {
    const p = pending.get(message.id);
    if (!p) return;
    pending.delete(message.id);
    clearTimeout(p.timer);
    if (message.ok) p.resolve(message);
    else p.reject(new BridgeRequestError(message.error?.code ?? "NETWORK", message.error?.message ?? "The extension refused the request"));
    return;
  }
  if (message?.type === "location") {
    lastLocation = (message as { location: PanelLocation | null }).location;
    locationListeners.forEach((l) => l(lastLocation ?? null));
  } else if (message?.type === "session") {
    const session = (message as { session: Session | null }).session;
    sessionListeners.forEach((l) => l(session));
  }
}

/** Sends a request to the shell; resolves with its reply (`ok` fields), rejects with BridgeRequestError. */
export async function bridgeRequest<T = Record<string, unknown>>(type: string, fields: Record<string, unknown> = {}, timeoutMs = 35_000): Promise<T> {
  await connectBridge();
  const id = nextId++;
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new BridgeRequestError("TIMEOUT", "The extension didn't answer in time"));
    }, timeoutMs);
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject, timer });
    port!.postMessage({ id, type, ...fields });
  });
}

/** An Onshape request through the shell, as a Response (as fetch would give). */
export async function bridgeOnshapeFetch(
  type: "onshape" | "image",
  path: string,
  init: { method?: "GET" | "POST"; body?: unknown; binary?: boolean } = {}
): Promise<Response> {
  const timeoutMs = init.binary ? 120_000 : 30_000;
  const reply = await bridgeRequest<FetchReply>(
    type,
    { method: init.method ?? "GET", path, body: init.body, accept: init.binary ? "binary" : "json", timeoutMs },
    timeoutMs + 5_000
  );
  const headers: Record<string, string> = { "Content-Type": reply.contentType };
  if (reply.retryAfter) headers["Retry-After"] = String(reply.retryAfter);
  // These statuses can't carry a body in a Response.
  const noBody = [101, 204, 205, 304].includes(reply.status);
  return new Response(noBody ? null : reply.body, { status: reply.status, headers });
}

/** The panel's tab location, now and on every change (pushed by the shell). */
export function onBridgeLocation(listener: (location: PanelLocation | null) => void): () => void {
  locationListeners.add(listener);
  if (lastLocation !== undefined) listener(lastLocation);
  return () => locationListeners.delete(listener);
}

/** The Google session changes (sign-in, sign-out, renewal: pushed by the shell). */
export function onBridgeSession(listener: (session: Session | null) => void): () => void {
  sessionListeners.add(listener);
  return () => sessionListeners.delete(listener);
}
