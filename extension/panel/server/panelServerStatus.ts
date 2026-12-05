/**
 * The panel's "server is being updated / waking up" banner (PanelServerBanner)
 * and the Publish lock that goes with it. Hears the panel's server calls
 * through ApiService's server hooks (the same detection as the website's
 * "being updated" screen, util/serverStatus.ts): the server's 503 while it
 * deploys, starts or lost its database, or no answer at all. Then GET /api is
 * checked every 5 s (or Retry-After) until it says "ready", and the banner
 * goes away. Unlike the website, the panel doesn't reload: edits not
 * published yet stay.
 */
import { useEffect, useState } from "react";
import { setServerHooks } from "../../../shared/util/api/ApiService";
import { downKind, probeServer, type ServerDown } from "../../../shared/util/api/serverDown";

export type PanelServerDown = Exclude<ServerDown, "siteUpdated">;

/** Shown only after 1.5 s, so a blip of under a second never flashes it. */
const SHOW_DELAY_MS = 1500;
const POLL_MS = 5000;
const CHANGE_EVENT = "bom-panel-server-status-change";

let shown: PanelServerDown | null = null;
let shownSince = 0;
let pending: PanelServerDown | null = null;
let showTimer: ReturnType<typeof setTimeout> | undefined;
let pollTimer: ReturnType<typeof setTimeout> | undefined;
/** The server has answered since the panel opened: no answer now means "updating", not "waking". */
let everAnswered = false;
let probing = false;

function setShown(next: PanelServerDown | null): void {
  if (next === shown) return;
  shown = next;
  shownSince = next ? Date.now() : 0;
  window.dispatchEvent(new Event(CHANGE_EVENT));
}

const asPanel = (down: ServerDown): PanelServerDown => (down === "siteUpdated" ? "updating" : down);

function schedulePoll(ms: number): void {
  clearTimeout(pollTimer);
  pollTimer = setTimeout(() => void poll(), ms);
}

async function poll(): Promise<void> {
  const result = await probeServer();
  if (result !== "no-answer" && result.down === null) {
    // Back: the banner goes, Publish works again.
    clearTimeout(showTimer);
    pending = null;
    everAnswered = true;
    setShown(null);
    return;
  }
  const kind = result === "no-answer" ? (everAnswered ? "updating" : "waking") : asPanel(result.down!);
  if (shown) setShown(kind);
  else pending = kind;
  schedulePoll(POLL_MS);
}

/** Something says the server is down: show the banner after the delay, and keep checking. */
function troubleSeen(kind: PanelServerDown, retryAfterSeconds?: number): void {
  if (shown || pending) return;
  pending = kind;
  showTimer = setTimeout(() => {
    if (pending) setShown(pending);
  }, SHOW_DELAY_MS);
  schedulePoll(retryAfterSeconds ? Math.min(retryAfterSeconds * 1000, POLL_MS) : POLL_MS);
}

/** Starts listening to the panel's server calls (once, from the panel's main.tsx). */
export function installPanelServerStatus(): void {
  setServerHooks({
    onAnswer: () => {
      everAnswered = true;
    },
    onTrouble: (trouble, retryAfter) => troubleSeen(asPanel(downKind(trouble, everAnswered)), retryAfter),
    // A request still running after 5 s: ask GET /api; only trouble there shows the banner.
    onSlow: () => {
      if (probing || shown || pending) return;
      probing = true;
      void probeServer().then((result) => {
        probing = false;
        if (result === "no-answer") troubleSeen(everAnswered ? "updating" : "waking");
        else if (result.down) troubleSeen(asPanel(result.down));
      });
    },
  });
}

/** The banner to show (null: none) and since when; Publish is locked while it's shown. */
export function usePanelServerDown(): { down: PanelServerDown | null; since: number } {
  const [state, setState] = useState({ down: shown, since: shownSince });
  useEffect(() => {
    const update = () => setState({ down: shown, since: shownSince });
    window.addEventListener(CHANGE_EVENT, update);
    update(); // in case it changed before this mounted
    return () => window.removeEventListener(CHANGE_EVENT, update);
  }, []);
  return state;
}
