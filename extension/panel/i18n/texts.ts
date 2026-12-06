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
import { fillIn, getLanguage } from "./language";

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
    remember(hebrew, english);
    return hebrew;
  }) as Translate<K>;
  Object.defineProperty(t, "pairs", { value: pairs });
  allDictionaries.push({ name, pairs });
  return t;
}

/**
 * The English of the Hebrew texts made lately (Hebrew → English), so what
 * goes to telemetry is in English whatever the panel shows (Monitor,
 * 2026-12-06: /tele groups one failure under one text). Only texts made by
 * texts(); the newest MAX_REMEMBERED are kept.
 */
const englishOf = new Map<string, string>();
const MAX_REMEMBERED = 500;
/** The shortest text put back in English inside a longer one. */
const MIN_PART = 8;

function remember(hebrew: string, english: string): void {
  if (hebrew === english) return;
  englishOf.delete(hebrew);
  englishOf.set(hebrew, english);
  if (englishOf.size > MAX_REMEMBERED) englishOf.delete(englishOf.keys().next().value!);
}

function englishVars(vars: Record<string, string | number>): Record<string, string | number> {
  if (englishOf.size === 0) return vars;
  const out: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(vars)) out[k] = typeof v === "string" ? toEnglish(v) : v;
  return out;
}

/**
 * A text shown in the panel, in English: each Hebrew text texts() made in it
 * (whole, or joined with others, or around a name) is put back in English.
 * Names, numbers and server messages stay as they are. English text is unchanged.
 */
export function toEnglish(text: string): string {
  if (!text || englishOf.size === 0 || !/[\u0590-\u05FF]/.test(text)) return text;
  const exact = englishOf.get(text);
  if (exact !== undefined) return exact;
  let out = text;
  // Longest first, so a whole message wins over a sentence inside it. Short
  // texts (כן, לא...) only as a whole: inside other words they'd be wrong.
  for (const [hebrew, english] of [...englishOf].sort((a, b) => b[0].length - a[0].length)) {
    if (hebrew.length >= MIN_PART && out.includes(hebrew)) out = out.split(hebrew).join(english);
  }
  return out;
}

/**
 * The text with its first letter small (a step inside a sentence: "failed
 * while checking..."). Hebrew has no capitals, so a Hebrew text is unchanged
 * on screen; it is set apart (U+2068/U+2069) so its English is kept small too.
 */
export function lowerFirst(text: string): string {
  const small = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
  const english = englishOf.get(text);
  if (english === undefined) return small(text);
  const marked = `\u2068${text}\u2069`;
  remember(marked, small(english));
  return marked;
}

/** "one" for 1, else "many" (both keys take {n}). */
export function counted<K extends string>(t: Translate<K>, n: number, one: K, many: K, vars: Record<string, string | number> = {}): string {
  return t(n === 1 ? one : many, { n, ...vars });
}
