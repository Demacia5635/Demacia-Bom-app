/**
 * The side panel's colour theme (the shared themes in shared/theme/themes.ts,
 * picked with the header's ThemePicker). Until one is picked the panel is on
 * "auto": light or dark, following the browser's (or the operating
 * system's) colour scheme. The choice is remembered under the same key as
 * the old light/dark switch, whose "light" and "dark" are theme ids too, so
 * a saved choice carries over unchanged.
 *
 * The panel's original dark look has no body class (applyTheme's darkClass:
 * false); light-based themes set light-theme-active, so the shared Table
 * styles and the panel's own light styles (panelLight.css) apply.
 */
import { createContext, useContext, useEffect, useState } from "react";
import { applyTheme as applySharedTheme, isThemeId, type ThemeId } from "../../../shared/theme/themes";

export type ThemePreference = "auto" | ThemeId;

const STORAGE_KEY = "demacia-bom:theme";
const LIGHT_QUERY = "(prefers-color-scheme: light)";

export function readThemePreference(): ThemePreference {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return isThemeId(saved) ? saved : "auto";
  } catch {
    return "auto";
  }
}

/** The theme shown for a preference ("auto": the browser's light or dark). */
export function resolveTheme(pref: ThemePreference, prefersLight = window.matchMedia(LIGHT_QUERY).matches): ThemeId {
  return pref === "auto" ? (prefersLight ? "light" : "dark") : pref;
}

/** Puts the theme on the page (before React mounts too: main.tsx, hostedMain.tsx). */
export function applyTheme(pref: ThemePreference): void {
  applySharedTheme(resolveTheme(pref), { darkClass: false });
}

export interface PanelTheme {
  /** The theme showing now. */
  theme: ThemeId;
  /** Picks a theme and remembers it. */
  choose: (id: ThemeId) => void;
}

export function usePanelTheme(): PanelTheme {
  const [pref, setPref] = useState<ThemePreference>(readThemePreference);
  const [theme, setTheme] = useState<ThemeId>(() => resolveTheme(pref));
  useEffect(() => {
    const show = () => {
      applyTheme(pref);
      setTheme(resolveTheme(pref));
    };
    show();
    try {
      if (pref === "auto") localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, pref);
    } catch {
      // Not remembered; it still applies until the panel closes.
    }
    if (pref !== "auto") return;
    const media = window.matchMedia(LIGHT_QUERY);
    media.addEventListener("change", show);
    return () => media.removeEventListener("change", show);
  }, [pref]);
  return { theme, choose: setPref };
}

/** The panel's theme, shared from PanelApp (null outside the panel). */
export const PanelThemeContext = createContext<PanelTheme | null>(null);

/** The panel's theme, or null when not inside the panel. */
export function usePanelThemeSetting(): PanelTheme | null {
  return useContext(PanelThemeContext);
}
