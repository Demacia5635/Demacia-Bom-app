/**
 * Keeps an open hosted panel on the website's newest build (6.0.0 is the last
 * manual install, so every change reaches users through the website).
 *
 * The bundle knows its own build (VITE_PANEL_BUILD, a commit + build time that
 * changes on every deploy); panel/version.json says the deployed one. The
 * panel checks it every few minutes and whenever it becomes visible. On a new
 * build it reloads itself quietly when nothing is in progress (the saved copy
 * of the tree keeps the user's place), or else shows a small bar with Reload.
 * The reload URL carries ?build=<new build>, so GitHub Pages' 10-minute cache
 * can't serve the old index.html.
 *
 * Bundled panels (Firefox, the extension's own) have no build: nothing runs.
 */
import { useEffect, useState } from "react";
import { isHostedPanel } from "../../extension/bridge/client";
import { onPanelActivity, panelHasWorkInProgress } from "./panelActivity";

/** This bundle's build ("" outside the hosted panel). */
export const PANEL_BUILD: string = isHostedPanel() ? (import.meta.env.VITE_PANEL_BUILD ?? "") : "";
/** The website's version this bundle came with (for the title's tooltip). */
export const PANEL_VERSION: string = isHostedPanel() ? (import.meta.env.VITE_PANEL_VERSION ?? "") : "";

export const CHECK_EVERY_MS = 5 * 60_000;
/** Shown when there are unpublished edits (wording pending the user's OK). */
export const NEW_VERSION_TEXT = "A new version of the panel is ready.";

/** The deployed build, if it differs from this bundle's (null: same, or unknown). */
export function newerBuild(mine: string, versionJson: unknown): string | null {
  if (!mine) return null;
  const deployed = (versionJson as { build?: unknown } | null)?.build;
  return typeof deployed === "string" && deployed !== "" && deployed !== mine ? deployed : null;
}

/** This page's URL for a build (keeps ?tab=, replaces ?build=). */
export function urlForBuild(href: string, build: string): string {
  const url = new URL(href);
  url.searchParams.set("build", build);
  return url.href;
}

async function deployedBuild(): Promise<string | null> {
  try {
    const res = await fetch(new URL("version.json", window.location.href), { cache: "no-store" });
    if (!res.ok) return null;
    return newerBuild(PANEL_BUILD, await res.json());
  } catch {
    return null; // offline or the website is down: try again later
  }
}

/** Typing in a field or a dialog open: a quiet reload would lose it. */
function inTheMiddleOfSomething(): boolean {
  const el = document.activeElement as HTMLElement | null;
  const typing = !!el && (["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || el.isContentEditable);
  return typing || document.querySelector('[role="dialog"], dialog[open]') !== null;
}

/** Loads the new build (a fresh hello to the shell follows). */
export const reloadPanel = (build: string): void => window.location.replace(urlForBuild(window.location.href, build));

/**
 * Watches for a new build. Returns the new build while there's work in
 * progress (show the bar), else null; reloads by itself otherwise.
 */
export function usePanelUpdate(): string | null {
  const [waiting, setWaiting] = useState<string | null>(null);

  useEffect(() => {
    if (!PANEL_BUILD) return;
    let found: string | null = null;
    const act = () => {
      if (!found) return;
      if (panelHasWorkInProgress() || inTheMiddleOfSomething()) setWaiting(found);
      else reloadPanel(found);
    };
    const check = async () => {
      const build = await deployedBuild();
      if (build) {
        found = build;
        act();
      }
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") void check();
    };
    const timer = setInterval(() => void check(), CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", onVisible);
    // The edits were published (or discarded): now it can reload quietly.
    const stop = onPanelActivity(act);
    void check();
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
      stop();
    };
  }, []);

  return waiting;
}
