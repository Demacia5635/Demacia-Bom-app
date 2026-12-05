/**
 * The colour themes shared by the website and the extension panel.
 *
 * Every theme is built on one of the two original looks ("dark" or "light",
 * its `base`): applyTheme sets that look's body class exactly as before, so
 * all existing light/dark styles keep working. A theme other than those two
 * also sets data-theme on <body>; themes.css then re-points Tailwind's neutral
 * colour variables (zinc, gray, white) for the whole page. Accent and status
 * colours are never changed, so the status / priority pills read the same
 * everywhere.
 *
 * "dark" and "light" are the ids the website and the panel already store, so
 * saved choices carry over with no migration.
 */
import "./themes.css";

export type ThemeId = "dark" | "light" | "dim" | "ocean" | "violet" | "midnight";

export interface ThemeInfo {
  id: ThemeId;
  label: string;
  /** The original look this theme is built on. */
  base: "dark" | "light";
  /** The colours drawn in the picker's circle and used to tint its popover. */
  swatch: { background: string; surface: string; accent: string; text: string; muted: string; border: string };
}

/** In the picker's order: the light looks, then the dark ones from lighter to darker. */
export const THEMES: readonly ThemeInfo[] = [
  { id: "light", label: "Light", base: "light", swatch: { background: "#fafafa", surface: "#ffffff", accent: "#2563eb", text: "#18181b", muted: "#71717a", border: "#e4e4e7" } },
  { id: "dim", label: "Dim", base: "dark", swatch: { background: "#252930", surface: "#2e333b", accent: "#3b82f6", text: "#e8eaed", muted: "#b3b9c1", border: "#3a4049" } },
  { id: "ocean", label: "Ocean", base: "dark", swatch: { background: "#071a33", surface: "#0c2547", accent: "#3b82f6", text: "#e3edfa", muted: "#a3c3ea", border: "#123566" } },
  { id: "violet", label: "Violet", base: "dark", swatch: { background: "#160c26", surface: "#221338", accent: "#3b82f6", text: "#eee5fb", muted: "#c0a6e8", border: "#321d52" } },
  { id: "midnight", label: "Midnight", base: "dark", swatch: { background: "#0a1120", surface: "#121b2e", accent: "#3b82f6", text: "#e1e8f3", muted: "#9fb0cc", border: "#1c2840" } },
  { id: "dark", label: "Dark", base: "dark", swatch: { background: "#030712", surface: "#18181b", accent: "#2563eb", text: "#f4f4f5", muted: "#a1a1aa", border: "#27272a" } },
];

/** The theme for a new visitor (today's default). */
export const DEFAULT_THEME: ThemeId = "dark";

export function isThemeId(value: unknown): value is ThemeId {
  return THEMES.some((t) => t.id === value);
}

export function themeInfo(id: ThemeId): ThemeInfo {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}

export interface ApplyThemeOptions {
  /** The panel's original dark look has no body class; pass false there. Default true (the website's dark-theme-active). */
  darkClass?: boolean;
}

/**
 * Puts a theme on the page, outside React too (before the first paint):
 * the base look's body class, data-theme for the extra themes, and the
 * browser's color-scheme for scrollbars and form controls.
 */
export function applyTheme(id: ThemeId, { darkClass = true }: ApplyThemeOptions = {}): void {
  const { base } = themeInfo(id);
  const body = document.body;
  body.classList.toggle("light-theme-active", base === "light");
  body.classList.toggle("dark-theme-active", base === "dark" && darkClass);
  if (id === "dark" || id === "light") delete body.dataset.theme;
  else body.dataset.theme = id;
  document.documentElement.style.colorScheme = base;
}
