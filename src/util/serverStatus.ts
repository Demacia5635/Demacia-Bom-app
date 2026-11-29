import { useEffect, useState } from "react";
import { setServerHooks, type ServerTrouble } from "./ApiService";
import { BACKEND_HOST } from "./backendHost";

/**
 * The website's "being updated" screen: while the server is redeploying,
 * waking from sleep, or reconnecting to its database, the page is covered by a
 * calm notice (ServerUpdatingScreen) instead of failing requests. GET /api is
 * checked every 5 s (or Retry-After); when it says "ready", the page reloads.
 * Also the GitHub Pages swap after a website deploy (a missing page file):
 * reload once, or show "The website was just updated" if that just happened.
 */
export type ServerDown = "updating" | "waking" | "database" | "siteUpdated";

/** Shown only after 1.5 s, so a blip of under a second never flashes it. */
const SHOW_DELAY_MS = 1500;
const POLL_MS = 5000;
const PROBE_TIMEOUT_MS = 5000;
const RELOAD_KEY = "bom-site-reloaded-at";
const CHANGE_EVENT = "bom-server-status-change";

let shown: ServerDown | null = null;
let shownSince = 0;
let pending: ServerDown | null = null;
let showTimer: ReturnType<typeof setTimeout> | undefined;
let pollTimer: ReturnType<typeof setTimeout> | undefined;
/** The server has answered since the page opened: no answer now means "updating", not "waking". */
let everAnswered = false;
let probing = false;

function setShown(next: ServerDown | null): void {
  if (next === shown) return;
  shown = next;
  shownSince = next ? Date.now() : 0;
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

/** The screen for a kind of trouble. */
export function downKind(trouble: ServerTrouble, answeredBefore: boolean): ServerDown {
  if (trouble === "DEPLOYING") return "updating";
  if (trouble === "STARTING") return "waking";
  if (trouble === "DB_UNAVAILABLE") return "database";
  return answeredBefore ? "updating" : "waking";
}

/** GET /api's state as a screen, null when it's ready. */
export function downFromState(state: unknown, database: unknown): ServerDown | null {
  if (state === "stopping") return "updating";
  if (state === "starting") return "waking";
  if (database === "disconnected") return "database";
  return null;
}

/** GET /api (public, no secret): the server's state, or "no answer" within 5 s. */
async function probe(): Promise<{ down: ServerDown | null } | "no-answer"> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    const res = await fetch(`${BACKEND_HOST}/api`, { signal: controller.signal, cache: "no-store" });
    const body = (await res.json().catch(() => null)) as { state?: string; database?: string } | null;
    if (!res.ok || !body) return "no-answer";
    return { down: downFromState(body.state, body.database) };
  } catch {
    return "no-answer";
  } finally {
    clearTimeout(timer);
  }
}

function schedulePoll(ms: number): void {
  clearTimeout(pollTimer);
  pollTimer = setTimeout(() => void poll(), ms);
}

async function poll(): Promise<void> {
  const result = await probe();
  if (result !== "no-answer" && result.down === null) {
    // Back. If the screen showed, start over with a full reload (the user's choice);
    // a blip that never showed it just ends.
    clearTimeout(showTimer);
    pending = null;
    if (shown) window.location.reload();
    return;
  }
  const kind = result === "no-answer" ? (everAnswered ? "updating" : "waking") : result.down!;
  if (shown && shown !== "siteUpdated" && shown !== kind) setShown(kind);
  else if (!shown) pending = kind;
  schedulePoll(POLL_MS);
}

/** Something says the server is down: show the screen after the delay, and keep checking. */
function troubleSeen(kind: ServerDown, retryAfterSeconds?: number): void {
  if (shown) return;
  if (!pending) {
    pending = kind;
    showTimer = setTimeout(() => {
      if (pending) setShown(pending);
    }, SHOW_DELAY_MS);
    schedulePoll(retryAfterSeconds ? Math.min(retryAfterSeconds * 1000, POLL_MS) : POLL_MS);
  }
}

setServerHooks({
  onAnswer: () => {
    everAnswered = true;
  },
  onTrouble: (trouble, retryAfter) => troubleSeen(downKind(trouble, everAnswered), retryAfter),
  // A request still running after 5 s: ask GET /api; only no answer there shows the screen.
  onSlow: () => {
    if (probing || shown || pending) return;
    probing = true;
    void probe().then((result) => {
      probing = false;
      if (result === "no-answer") troubleSeen(everAnswered ? "updating" : "waking");
      else if (result.down) troubleSeen(result.down);
    });
  },
});

/**
 * A page file missing after a website deploy (GitHub Pages swapped versions):
 * reload once to get the new version; if that already happened in the last
 * 30 s, show "The website was just updated" with a Reload button instead.
 */
export function handleSiteUpdated(): void {
  let last = 0;
  try {
    last = Number(sessionStorage.getItem(RELOAD_KEY)) || 0;
  } catch {
    // Storage blocked: reload once anyway.
  }
  if (Date.now() - last < 30_000) {
    setShown("siteUpdated");
    return;
  }
  try {
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    // Not remembered: a loop is still stopped by the browser's own reload limits.
  }
  window.location.reload();
}

/** The screen to show (null: none), and since when (for "taking longer than usual"). */
export function useServerDown(): { down: ServerDown | null; since: number } {
  const [state, setState] = useState({ down: shown, since: shownSince });
  useEffect(() => {
    const update = () => setState({ down: shown, since: shownSince });
    window.addEventListener(CHANGE_EVENT, update);
    return () => window.removeEventListener(CHANGE_EVENT, update);
  }, []);
  return state;
}
