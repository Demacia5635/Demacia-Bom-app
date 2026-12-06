/**
 * The panel's words in English and Hebrew (the ENG / עבר switch, 2026-12-06).
 * Each area keeps one dictionary in i18n/texts/, every entry an
 * [English, Hebrew] pair with the same {name} placeholders:
 *
 *   const t = texts({ refresh: ["Refresh BOM", "רענון BOM"], parts: ["{n} parts", "{n} חלקים"] });
 *   t("parts", { n: 3 });
 *
 * t() reads the language when it is called (shared/i18n/language.ts), so a
 * component that shows text calls useLanguage() to redraw on a switch, and a
 * memo that builds text lists the language among its dependencies.
 * One and many are separate keys (Hebrew counts differently).
 */
import { fillIn, getLanguage, rememberEnglish, toEnglish as sharedToEnglish } from "./language";

/** [English, Hebrew]. */
export type TextPair = readonly [en: string, he: string];

export interface Translate<K extends string> {
  (key: K, vars?: Record<string, string | number>): string;
  /** The dictionary (the coverage test reads it). */
  readonly pairs: Readonly<Record<K, TextPair>>;
}

/** Every dictionary made, for the coverage test. */
export const allDictionaries: { name: string; pairs: Readonly<Record<string, TextPair>> }[] = [];

export function texts<K extends string>(pairs: Record<K, TextPair>, name = "texts"): Translate<K> {
  const t = ((key: K, vars?: Record<string, string | number>) => {
    const [en, he] = pairs[key] ?? [key, ""];
    // English: the text, with any panel text among the values in English too (telemetry, toEnglish).
    const english = fillIn(en || key, vars && englishVars(vars));
    if (getLanguage() !== "he" || !he) return english;
    const hebrew = fillIn(he, vars);
    rememberEnglish(hebrew, english);
    return hebrew;
  }) as Translate<K>;
  Object.defineProperty(t, "pairs", { value: pairs });
  allDictionaries.push({ name, pairs });
  return t;
}

function englishVars(vars: Record<string, string | number>): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(vars)) out[k] = typeof v === "string" ? toEnglish(v) : v;
  return out;
}

const HEBREW = /[\u0590-\u05FF]/;

/**
 * A text shown in the panel, in English, for telemetry (Monitor, 2026-12-06:
 * /tele groups one failure under one text). The record of Hebrew texts and
 * their English is the one shared with the website (shared/i18n/language.ts:
 * rememberEnglish, toEnglish), so panel and website texts in one message both
 * go back. Names, numbers and server messages stay as they are; text with no
 * Hebrew is returned at once (t() calls this on every value it fills in).
 */
export function toEnglish(text: string): string {
  return text && HEBREW.test(text) ? sharedToEnglish(text) : text;
}

/**
 * The text with its first letter small (a step inside a sentence: "failed
 * while checking..."). Hebrew has no capitals, so a Hebrew text is unchanged
 * on screen; it is set apart (U+2068/U+2069) so its English is kept small too.
 */
export function lowerFirst(text: string): string {
  const small = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
  // Hebrew whose English is known: toEnglish gives it back changed.
  const english = toEnglish(text);
  if (english === text) return small(text);
  const marked = `\u2068${text}\u2069`;
  rememberEnglish(marked, small(english));
  return marked;
}

/** "one" for 1, else "many" (both keys take {n}). */
export function counted<K extends string>(t: Translate<K>, n: number, one: K, many: K, vars: Record<string, string | number> = {}): string {
  return t(n === 1 ? one : many, { n, ...vars });
}
