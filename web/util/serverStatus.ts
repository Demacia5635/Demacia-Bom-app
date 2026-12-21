import { useEffect, useState } from "react";
import { setServerHooks } from "../../shared/util/api/ApiService";
import { downKind, probeServer as probe, type ServerDown } from "../../shared/util/api/serverDown";
import { hasUnsavedEdits } from "./saveTracker";

/**
 * The website's "server is down" state: while the server is redeploying,
 * waking from sleep, or reconnecting to its database, the page is covered by
 * the loading screen (layout/SiteIntro.tsx) instead of failing requests, so
 * nobody edits into a server that isn't there. GET /api is checked every 5 s
 * (or Retry-After); when it says "ready", the page reloads if a request failed
 * meanwhile (to load it again), unless an edit is still waiting or wasn't
 * saved: then the screen just lifts, and the page's "Not saved" notice stays
 * (the edit is retried with its next change). Requests that were only slow
 * and got their answer: the screen just lifts, onto the page they filled.
 * Also the GitHub Pages swap after a website deploy (a missing page file):
 * reload once, or show "The website was just updated" if that just happened.
 */
// The rules (shared with the extension panel's banner): shared/util/api/serverDown.ts.
export { downFromState, downKind, type ServerDown } from "../../shared/util/api/serverDown";

/** Shown only after 1.5 s, so a blip of under a second never flashes it. */
const SHOW_DELAY_MS = 1500;
const POLL_MS = 5000;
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
/** A request failed because the server was down (not just slow): recovery reloads the page. */
let failedWhileDown = false;

function setShown(next: ServerDown | null): void {
  if (next === shown) return;
  shown = next;
  shownSince = next ? Date.now() : 0;
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

function schedulePoll(ms: number): void {
  clearTimeout(pollTimer);
  pollTimer = setTimeout(() => void poll(), ms);
}

async function poll(): Promise<void> {
  const result = await probe();
  if (result !== "no-answer" && result.down === null) {
    // Back. If the screen showed and a request failed meanwhile, start over
    // with a full reload (the user's choice), but never over edits not on the
    // server yet: then just lift the screen. Nothing failed (requests were only
    // slow), or a blip that never showed it: it just ends.
    clearTimeout(showTimer);
    pending = null;
    const failed = failedWhileDown;
    failedWhileDown = false;
    if (shown) {
      if (failed && !hasUnsavedEdits()) window.location.reload();
      else setShown(null);
    }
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
  onTrouble: (trouble, retryAfter) => {
    failedWhileDown = true;
    troubleSeen(downKind(trouble, everAnswered), retryAfter);
  },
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
