/**
 * The Chrome shell's side panel (shell/panel.html): a full-size iframe of the
 * hosted panel (the website's /panel/), and the bridge it talks through
 * (bridge/protocol.ts). This is the installed extension's only page, and it
 * is never reinstalled (the last manual install, 6.0.0), so it stays small
 * and general: the panel's features live on the website.
 *
 * - Handshake: a hello from the panel is accepted only from the website's
 *   origin AND from this page's own iframe; the welcome (with a private
 *   MessagePort) is posted to the website's origin only.
 * - Onshape: only allow-listed requests (bridge/allowList.ts), on this
 *   panel's own tab's Onshape server, at most 300 a minute, and nothing at all
 *   before the user signed in with Google (the user's rule).
 * - Shown here: "website unreachable" (with Retry) and "didn't answer".
 *
 * Firefox (6.1.0 F) builds this same page as its sidebar (one per tab,
 * background.firefox.ts). Its differences are checks on __BROWSER__, which
 * the Chrome build folds away (its output stays byte-identical to 6.0.0):
 * no "copy" request (clipboardWrite would show an install warning and hold
 * back the automatic update; the panel copies on the click itself, the
 * iframe has allow="clipboard-write"), the welcome says "firefox", and the
 * version shown is "6.1.0 F" (a manifest version may only hold numbers).
 */
import { isAllowedTabUrl } from "../../common/bridge/allowList";
import { FEATURES, HELLO, PROTOCOL, WELCOME, type Hello, type Welcome } from "../../common/bridge/protocol";
import { createRateLimiter } from "../../common/bridge/rateLimit";
import {
  onSessionChange,
  readSession,
  refreshIfNeeded,
  signIn,
  signOut,
  SignInError,
  type GoogleSession,
} from "../../common/googleSession";
import { reportPanelOpen, watchOwnOnshapeTab, type OnshapeLocation } from "../../common/onshapeTab";
import { BridgeError, forwardOnshapeRequest } from "./onshapeRequest";
import { notificationIcon } from "./notifyIcon";
import { readShellOptions } from "./shellOptions";
import { panelUrlFor } from "./panelUrl";
import { createSignInGate, SignInBusyError } from "./signInGate";
import "./shell.css";

/** The hosted panel (a dev build points at localhost: vite.extension.config.ts). */
const PANEL_URL: string = __PANEL_URL__;
const PANEL_ORIGIN = new URL(PANEL_URL).origin;
/** No hello within this long: the panel didn't start. */
const HELLO_TIMEOUT_MS = 15_000;
/** The website check before showing "can't reach". */
const SITE_CHECK_TIMEOUT_MS = 5_000;
/** The approved wording (A1 design v2, §4). */
const UNREACHABLE = "Can't reach the Demacia BOM website. Check your internet connection, then Retry.";
/** Onshape images at once (today's limit in images.ts). */
const IMAGE_CONCURRENCY = 4;

const frame = document.getElementById("panel") as HTMLIFrameElement;
const notice = document.getElementById("notice") as HTMLDivElement;

let tabId: number | null = null;
let location: OnshapeLocation | null = null;
let port: MessagePort | null = null;
let helloTimer: ReturnType<typeof setTimeout> | undefined;

// ---- Showing the panel, or why it can't show ----

function showNotice(text: string): void {
  notice.replaceChildren();
  const p = document.createElement("p");
  p.textContent = text;
  const retry = document.createElement("button");
  retry.type = "button";
  retry.textContent = "Retry";
  retry.addEventListener("click", () => loadPanel());
  notice.append(p, retry);
  notice.hidden = false;
  frame.hidden = true;
}

function hideNotice(): void {
  notice.hidden = true;
  frame.hidden = false;
}

/** Loads (or reloads) the hosted panel: its newest build, after checking the website answers. */
function loadPanel(): void {
  port?.close();
  port = null;
  hideNotice();
  clearTimeout(helloTimer);
  const load = ++loads;
  void fetch(new URL("version.json", PANEL_URL), { cache: "no-store", signal: AbortSignal.timeout(SITE_CHECK_TIMEOUT_MS) })
    .then(async (res) => {
      if (!res.ok) throw new Error(String(res.status));
      return ((await res.json()) as { build?: unknown }).build;
    })
    .then(
      (build) => {
        if (load !== loads) return; // a newer Retry started meanwhile
        frame.src = panelUrlFor(PANEL_URL, tabId, build);
        helloTimer = setTimeout(() => {
          // The website's panel didn't start (or couldn't be fetched).
          if (!port) showNotice(UNREACHABLE);
        }, HELLO_TIMEOUT_MS);
      },
      () => {
        if (load === loads && !port) showNotice(UNREACHABLE);
      }
    );
}
let loads = 0;

// ---- The bridge ----

const onshapeLimit = createRateLimiter(300, 60);
const openTabLimit = createRateLimiter(10, 10);
/** Copies for the panel (Sec's L12): the website can't keep rewriting the clipboard. */
const copyLimit = createRateLimiter(20, 5);
/** Google sign-in windows: one at a time, none within 2 s of the last (L12). */
const signInOnce = createSignInGate(signIn, 2000);
let lastNotify = 0;
let imagesActive = 0;
const imageQueue: (() => void)[] = [];
const imageSlot = () =>
  new Promise<() => void>((resolve) => {
    const start = () => {
      imagesActive++;
      resolve(() => {
        imagesActive--;
        imageQueue.shift()?.();
      });
    };
    if (imagesActive < IMAGE_CONCURRENCY) start();
    else imageQueue.push(start);
  });

type Reply = { ok: true; [key: string]: unknown } | { ok: false; error: { code: string; message: string } };

const fail = (code: string, message: string): Reply => ({ ok: false, error: { code, message } });

async function handle(message: Record<string, unknown>): Promise<{ reply: Reply; transfer?: Transferable[] }> {
  switch (message.type) {
    case "onshape":
    case "image": {
      // The user's rule: no Google sign-in, no communication with Onshape.
      if (!(await readSession())) return { reply: fail("NO_GOOGLE_SESSION", "Sign in with Google first") };
      if (!onshapeLimit.take()) return { reply: fail("RATE_LIMITED", "Too many Onshape requests; wait a moment") };
      const release = message.type === "image" ? await imageSlot() : () => {};
      try {
        const method = message.type === "image" ? "GET" : message.method;
        const accept = message.type === "image" ? "binary" : message.accept;
        const result = await forwardOnshapeRequest(location?.server ?? null, {
          method,
          path: message.path,
          body: message.body,
          timeoutMs: message.timeoutMs,
          accept,
        });
        return { reply: { ok: true, ...result }, transfer: [result.body] };
      } catch (err) {
        if (err instanceof BridgeError) return { reply: fail(err.code, err.message) };
        return { reply: fail("NETWORK", String((err as Error)?.message || err)) };
      } finally {
        release();
      }
    }
    case "notify": {
      const now = Date.now();
      if (now - lastNotify < 5000) return { reply: { ok: true } };
      lastNotify = now;
      chrome.notifications.create({
        type: "basic",
        iconUrl: await notificationIcon(),
        title: String(message.title ?? "").slice(0, 100),
        message: String(message.body ?? "").slice(0, 220),
      });
      return { reply: { ok: true } };
    }
    case "openTab": {
      if (!isAllowedTabUrl(message.url, new URL(__WEBSITE_URL__).origin) && !isAllowedTabUrl(message.url, PANEL_ORIGIN)) {
        return { reply: fail("NOT_ALLOWED", "That link can't be opened from the panel") };
      }
      if (!openTabLimit.take()) return { reply: fail("RATE_LIMITED", "Too many links at once") };
      await chrome.tabs.create({ url: String(message.url) });
      return { reply: { ok: true } };
    }
    case "copy": {
      if (__BROWSER__ === "firefox") return { reply: fail("BAD_REQUEST", "Unknown request: copy") };
      const text = typeof message.text === "string" ? message.text : "";
      if (text.length === 0 || text.length > 100_000) return { reply: fail("BAD_REQUEST", "Nothing (or too much) to copy") };
      if (!copyLimit.take()) return { reply: fail("RATE_LIMITED", "Too many copies at once") };
      await navigator.clipboard.writeText(text);
      return { reply: { ok: true } };
    }
    case "session.get":
      return { reply: { ok: true, session: await refreshIfNeeded() } };
    case "session.refresh":
      return { reply: { ok: true, session: await refreshIfNeeded(true) } };
    case "session.signIn":
      try {
        return { reply: { ok: true, session: await signInOnce() } };
      } catch (err) {
        if (err instanceof SignInBusyError) return { reply: fail("RATE_LIMITED", err.message) };
        const reason = err instanceof SignInError ? err.reason : "failed";
        return { reply: fail(reason === "not-on-team" ? "NOT_ON_TEAM" : "SIGN_IN_FAILED", `${reason}: ${(err as Error)?.message || err}`) };
      }
    case "session.signOut":
      await signOut();
      return { reply: { ok: true } };
    case "shellOptions.get":
      return { reply: { ok: true, options: await readShellOptions() } };
    default:
      return { reply: fail("BAD_REQUEST", `Unknown request: ${String(message.type)}`) };
  }
}

function push(message: Record<string, unknown>): void {
  port?.postMessage(message);
}

window.addEventListener("message", (event: MessageEvent) => {
  // Only our website, and only from this page's own iframe.
  if (event.origin !== PANEL_ORIGIN || event.source !== frame.contentWindow) return;
  const hello = event.data as Hello;
  if (hello?.type !== HELLO) return;

  // Every hello gets a fresh channel: the panel says hello once per load
  // (often before the iframe's "load" event fires), so a new hello means a
  // new panel and the old channel is dead.
  port?.close();
  const channel = new MessageChannel();
  port = channel.port1;
  clearTimeout(helloTimer);
  hideNotice();
  port.onmessage = (e: MessageEvent) => {
    const message = e.data as Record<string, unknown>;
    if (!message || typeof message !== "object" || typeof message.id !== "number") return;
    const id = message.id;
    void handle(message).then(
      ({ reply, transfer }) => port?.postMessage({ id, ...reply }, transfer ?? []),
      (err) => port?.postMessage({ id, ok: false, error: { code: "NETWORK", message: String((err as Error)?.message || err) } })
    );
  };
  const welcome: Welcome = {
    type: WELCOME,
    protocol: PROTOCOL,
    features: __BROWSER__ === "firefox" ? FEATURES.filter((f) => f !== "copy") : [...FEATURES],
    shellVersion: __BROWSER__ === "firefox" ? `${chrome.runtime.getManifest().version} F` : chrome.runtime.getManifest().version,
    browser: __BROWSER__,
    tabId,
  };
  frame.contentWindow?.postMessage(welcome, PANEL_ORIGIN, [channel.port2]);
  push({ type: "location", location });
});

// ---- Start ----

reportPanelOpen();
onSessionChange((session: GoogleSession | null) => push({ type: "session", session }));
let started = false;
watchOwnOnshapeTab((ownTabId, next) => {
  tabId = ownTabId;
  location = next;
  push({ type: "location", location });
  if (!started) {
    started = true;
    loadPanel();
  }
});
