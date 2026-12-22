/**
 * The site's opening animation, and its loading screen.
 *
 * Intro, once per visit (a browser tab's session): "Demacia PIM" appears
 * letter by letter ("PIM" and the logo in the Demacia purple of the
 * extension's Onshape button), the letters hop and settle, the logo rises
 * above them, then everything zooms toward the viewer and fades onto the
 * page (about 2.6 s). A click, a tap or any key skips it.
 *
 * Slow first load: when the first page (its code and all the data it asks
 * for, including what it asks for once drawn) is still loading after about
 * 1 s, the same screen stays up (after the intro, or straight away on a later
 * visit): the letters hop in a calm wave, with what is loading and for how
 * long under them. Once nothing has been loading for a moment (everything
 * arrived, or a request failed: the page then shows its usual error), it
 * zooms into the finished page, once: the page is never seen half loaded,
 * and the screen never comes back for that first load. Skippable too.
 *
 * Server down (util/serverStatus.ts: waking up, being updated, reconnecting
 * to its database), at the start or in the middle of a visit: the same
 * screen, saying so, and NOT skippable: it covers the whole page so nobody
 * edits into a server that isn't there. It lifts when the server is back
 * (the page reloads, or keeps its unsaved edits). After a website deploy
 * ("The website was just updated") it has a Reload button.
 *
 * With "reduce motion": no intro; the loading screens stand still.
 * Styles: styles/intro.css.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { pendingRequests, type PendingRequest } from "../../shared/util/api/slowRequests";
import { strings as apiStrings } from "../../shared/util/api/api.strings";
import { useLanguage, isRtl } from "../../shared/i18n/language";
import { useServerDown, type ServerDown } from "../util/serverStatus";
import { isPageCodeLoading } from "../util/firstLoad";
import { strings } from "./layout.strings";
import "../styles/intro.css";

const PLAYED_KEY = "introPlayed";
const NAME = "Demacia PIM";
/** The intro until the zoom starts (intro.css). */
const INTRO_MS = 2050;
/** The zoom into the page. */
const OUT_MS = 550;
/** The quick fade after a skip. */
const SKIP_MS = 180;
/** A first load still waiting after this long gets the loading screen. */
const SLOW_MS = 1000;
/** Nothing loading for this long: the first page is complete (a page asks for more once drawn). */
const QUIET_MS = 400;
/** How often the loading line and "still loading?" are checked. */
const TICK_MS = 250;
/** The server-waking hint after this long (as SlowRequestNotice). */
const WAKING_HINT_S = 8;
/** Down this long: "tell the admin". */
const TAKING_LONG_MS = 2 * 60_000;

type Phase = "intro" | "wait" | "out" | "skip" | "done";
type Key = keyof typeof strings.en;

const DOWN_TEXT: Record<ServerDown, { title: Key; line: Key }> = {
  updating: { title: "updatingTitle", line: "updatingLine" },
  waking: { title: "wakingTitle", line: "wakingLine" },
  database: { title: "databaseTitle", line: "databaseLine" },
  siteUpdated: { title: "siteUpdatedTitle", line: "siteUpdatedLine" },
};

const reducedMotion = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

/** Whether this visit still has its intro to play; marks it played. */
function takeIntro(): boolean {
  try {
    if (reducedMotion()) return false;
    if (sessionStorage.getItem(PLAYED_KEY)) return false;
    sessionStorage.setItem(PLAYED_KEY, "1");
    return true;
  } catch {
    return false; // storage blocked: none, rather than one on every page
  }
}

// Decided once per page load, so React's StrictMode double mount or a
// re-render doesn't replay it.
const PLAY_THIS_LOAD = typeof window !== "undefined" && takeIntro();

/** The oldest server load (GET) still running, or null. Saves don't count: the page isn't waiting on them. */
function oldestLoad(): PendingRequest | null {
  let oldest: PendingRequest | null = null;
  for (const p of pendingRequests()) {
    if (p.target !== "server" || p.method !== "GET") continue;
    if (!oldest || p.startedAt < oldest.startedAt) oldest = p;
  }
  return oldest;
}

/** The first page is still on its way: its code, or data from the server. */
const busy = () => isPageCodeLoading() || !!oldestLoad();

const LOGO = `${import.meta.env.BASE_URL}favicon.svg`;

export default function SiteIntro() {
  const t = strings.useT();
  const tApi = apiStrings.useT();
  const rtl = isRtl(useLanguage());
  const { down, since } = useServerDown();
  const [phase, setPhase] = useState<Phase>(PLAY_THIS_LOAD ? "intro" : "done");
  /** The first load was slow: this is a loading screen (not just the intro). */
  const [loading, setLoading] = useState(false);
  const [load, setLoad] = useState<{ label: string; seconds: number } | null>(null);
  const [now, setNow] = useState(() => Date.now());
  /** The intro has ended once: a later screen shows everything in place. */
  const [introOver, setIntroOver] = useState(!PLAY_THIS_LOAD);
  /** The first load is over (complete, or the screen left): it never brings the screen back. */
  const firstLoadOver = useRef(false);
  /** When something was last loading (for QUIET_MS). */
  const lastBusy = useRef(0);
  const downRef = useRef(down);
  useEffect(() => {
    downRef.current = down;
  }, [down]);
  /** The screen goes away (zoom or skip); later screens show everything in place. */
  const leave = (how: "out" | "skip") => {
    setIntroOver(true);
    firstLoadOver.current = true;
    setPhase(how);
  };

  // The first load, watched until complete: still loading after SLOW_MS? Then this is a loading screen.
  useEffect(() => {
    const started = Date.now();
    lastBusy.current = started;
    const timer = window.setInterval(() => {
      if (firstLoadOver.current) return window.clearInterval(timer);
      const t = Date.now();
      if (busy()) lastBusy.current = t;
      else if (t - lastBusy.current >= QUIET_MS && t - started >= SLOW_MS) {
        firstLoadOver.current = true; // complete in time: no loading screen
        return window.clearInterval(timer);
      }
      if (t - started < SLOW_MS || !busy()) return;
      setLoading(true);
      // Not playing the intro (a later visit, or reduce motion): straight to the loading screen.
      setPhase((p) => (p === "done" ? "wait" : p));
    }, TICK_MS / 2);
    return () => window.clearInterval(timer);
  }, []);

  // The intro ends: the zoom, or (still loading, or the server down) the calm loop.
  useEffect(() => {
    if (phase !== "intro") return;
    const timer = window.setTimeout(() => {
      if (busy() || Date.now() - lastBusy.current < QUIET_MS || downRef.current) {
        setLoading(true);
        setPhase("wait");
      } else leave("out");
    }, INTRO_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  // The server down: the screen (shownPhase below) counts the seconds.
  useEffect(() => {
    if (!down) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [down]);

  // The loop: the loading line, until nothing has loaded for QUIET_MS (arrived or failed) and the server is up.
  useEffect(() => {
    if (phase !== "wait") return;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      const oldest = oldestLoad();
      if (busy() || downRef.current) lastBusy.current = t;
      else if (t - lastBusy.current >= QUIET_MS) {
        leave("out");
        return;
      }
      setLoad(oldest ? { label: oldest.label, seconds: Math.floor((Date.now() - oldest.startedAt) / 1000) } : null);
    };
    tick();
    const timer = window.setInterval(tick, TICK_MS);
    return () => window.clearInterval(timer);
  }, [phase]);

  // The zoom (or the skip fade), then gone.
  useEffect(() => {
    if (phase !== "out" && phase !== "skip") return;
    const timer = window.setTimeout(() => setPhase("done"), phase === "out" ? OUT_MS : SKIP_MS);
    return () => window.clearTimeout(timer);
  }, [phase]);

  // A click, a tap or a key skips it, but never while the server is down.
  const showing = phase === "intro" || phase === "wait" || phase === "out";
  useEffect(() => {
    if (!showing) return;
    const skip = () => {
      if (!downRef.current) leave("skip");
    };
    window.addEventListener("keydown", skip, true);
    window.addEventListener("pointerdown", skip, true);
    return () => {
      window.removeEventListener("keydown", skip, true);
      window.removeEventListener("pointerdown", skip, true);
    };
  }, [showing]);

  // While the screen covers the page, the page behind it can't make the document scroll (no scrollbar
  // flashing at the side). Unlocked as the screen starts to fade, while it still covers the page, so a
  // tall page's scrollbar appears under it rather than shifting the page once it's visible.
  const covering = phase === "intro" || phase === "wait" || !!down;
  // Before the first paint, so the page behind never shows a scrollbar.
  useLayoutEffect(() => {
    if (!covering) return;
    const root = document.documentElement;
    root.classList.add("pim-intro-lock");
    return () => root.classList.remove("pim-intro-lock");
  }, [covering]);

  if (phase === "done" && !down) return null;
  // Down while skipped or done: the screen comes back.
  const shownPhase: Phase = down && (phase === "done" || phase === "skip" || phase === "out") ? "wait" : phase;
  const classes = [
    "pim-intro",
    `pim-intro-${shownPhase}`,
    // A loading screen that didn't start with the intro: everything already in place.
    introOver ? "pim-intro-direct" : "",
    down ? "pim-intro-down" : "",
  ].join(" ");

  const downText = down ? DOWN_TEXT[down] : null;
  const downSeconds = down ? Math.max(0, Math.floor((now - since) / 1000)) : 0;
  const takingLong = down && down !== "siteUpdated" && now - since > TAKING_LONG_MS;

  return createPortal(
    <div className={classes} role={down ? "alertdialog" : undefined} aria-modal={down ? true : undefined}>
      {/* The name and logo are decoration; the lines below are read out. */}
      <div className="pim-intro-stage" dir="ltr" aria-hidden="true">
        <span className="pim-intro-logo" style={{ maskImage: `url(${LOGO})`, WebkitMaskImage: `url(${LOGO})` }} />
        <span className="pim-intro-name">
          {[...NAME].map((ch, i) => (
            <span key={i} className="pim-intro-letter" style={{ ["--i" as string]: i }}>
              {ch === " " ? " " : ch}
            </span>
          ))}
        </span>
      </div>
      {shownPhase === "wait" && downText && (
        <div className="pim-intro-status" dir={rtl ? "rtl" : "ltr"} role="status" aria-live="polite">
          <div>
            {t(downText.title)}
            {down !== "siteUpdated" && downSeconds > 0 && <>… <bdi dir="ltr">{downSeconds} s</bdi></>}
          </div>
          <div className="pim-intro-hint">{t(downText.line)}</div>
          {down === "siteUpdated" ? (
            <button type="button" className="pim-intro-button" onClick={() => window.location.reload()}>
              {t("reload")}
            </button>
          ) : (
            <div className="pim-intro-hint">{t("checkingAgain")}</div>
          )}
          {takingLong && <div className="pim-intro-hint pim-intro-warn">{t("takingLong")}</div>}
        </div>
      )}
      {shownPhase === "wait" && !downText && loading && (
        <div className="pim-intro-status" dir={rtl ? "rtl" : "ltr"} role="status" aria-live="polite">
          <div>
            {load ? load.label : tApi("server")}… {load && load.seconds > 0 && <bdi dir="ltr">{load.seconds} s</bdi>}
          </div>
          {load && load.seconds >= WAKING_HINT_S && <div className="pim-intro-hint">{tApi("slowServerHint")}</div>}
        </div>
      )}
    </div>,
    document.body,
  );
}
