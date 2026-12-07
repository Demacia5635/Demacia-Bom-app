import { useSyncExternalStore } from "react";

/**
 * The language picked (ENG / עבר), one place for the website and the hosted
 * extension panel (same origin, so the same stored value): kept per browser
 * under LANGUAGE_KEY, the same in every open tab, and applied to <html> as
 * lang + dir (Hebrew is right-to-left).
 *
 * Each app keeps its own dictionaries (createTranslator); this module only
 * stores the choice, applies the direction and formats.
 */
export type Language = "en" | "he";

export const LANGUAGE_KEY = "demacia-bom:language";

const listeners = new Set<(lang: Language) => void>();
let current: Language | null = null;

function stored(): Language {
  try {
    return localStorage.getItem(LANGUAGE_KEY) === "he" ? "he" : "en";
  } catch {
    return "en"; // no storage (blocked, or not a browser)
  }
}

/** The language now: memory, else storage, else English. */
export function getLanguage(): Language {
  if (current === null) current = stored();
  return current;
}

/** Right-to-left (Hebrew). */
export const isRtl = (lang: Language = getLanguage()): boolean => lang === "he";

/** <html lang> and dir for the language (call before the first paint). */
export function applyLanguage(lang: Language = getLanguage()): void {
  if (typeof document === "undefined") return;
  document.documentElement.lang = lang;
  document.documentElement.dir = isRtl(lang) ? "rtl" : "ltr";
}

function notify(lang: Language): void {
  for (const fn of listeners) fn(lang);
}

/** Picks a language: kept for next time, applied to the page, and every listener told. */
export function setLanguage(lang: Language): void {
  current = lang;
  try {
    localStorage.setItem(LANGUAGE_KEY, lang);
  } catch {
    /* not kept */
  }
  applyLanguage(lang);
  notify(lang);
}

/**
 * Runs `fn` with the texts in `lang`, then goes back (nothing is stored,
 * applied or told): for showing one text in both languages at once, e.g. the
 * development page of every error text (#/dev/errors).
 */
export function inLanguage<T>(lang: Language, fn: () => T): T {
  const before = getLanguage();
  current = lang;
  try {
    return fn();
  } finally {
    current = before;
  }
}

let watchingOtherTabs = false;
function watchOtherTabs(): void {
  if (watchingOtherTabs || typeof window === "undefined") return;
  watchingOtherTabs = true;
  // Another tab (or the panel) picked a language.
  window.addEventListener("storage", (e) => {
    if (e.key !== LANGUAGE_KEY) return;
    const next = stored();
    if (next === current) return;
    current = next;
    applyLanguage(next);
    notify(next);
  });
}

/** Called on every change, here or in another tab. Returns the unsubscribe. */
export function subscribeLanguage(fn: (lang: Language) => void): () => void {
  watchOtherTabs();
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** The language, redrawing the component when it changes. */
export function useLanguage(): Language {
  return useSyncExternalStore((cb) => subscribeLanguage(() => cb()), getLanguage, () => "en");
}

/** The locale for dates and numbers (day/month order, Latin digits in both). */
export const localeOf = (lang: Language = getLanguage()): string => (lang === "he" ? "he-IL" : "en-GB");

/**
 * A value kept whole inside a sentence of the other direction (a column name,
 * catalog number or email in a Hebrew text): Unicode isolates, for plain text
 * (a title, a toast) where a <bdi> can't go.
 */
export const isolate = (value: string | number): string => `⁨${value}⁩`;

/** Puts {name} values into a text. */
export function fillIn(text: string, vars?: Record<string, string | number>): string {
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (whole, name: string) => (name in vars ? String(vars[name]) : whole));
}

/**
 * A t(key, vars) for one dictionary, in the language at call time. The Hebrew
 * dictionary must have every key (the type checks it); a key missing at run
 * time (or an empty text) falls back to English, then to the key itself.
 */
export function createTranslator<K extends string>(en: Record<K, string>, he: Record<K, string>) {
  return (key: K, vars?: Record<string, string | number>): string => {
    const hebrew = getLanguage() === "he" ? he[key] : undefined;
    const text = hebrew || en[key] || key;
    const shown = fillIn(text, vars);
    if (hebrew) {
      // Kept with its English (telemetry is always in English: toEnglish).
      const englishVars = vars && Object.fromEntries(Object.entries(vars).map(([k, v]) => [k, typeof v === "string" ? toEnglish(v) : v]));
      rememberEnglish(shown, fillIn(en[key] || key, englishVars));
    }
    return shown;
  };
}

/**
 * Hebrew texts shown lately, with their English: telemetry (the panel's
 * /tele reports) is always in English, whatever language is shown. Every
 * translator here records what it returns in Hebrew; the newest
 * ENGLISH_KEPT are kept.
 */
const ENGLISH_KEPT = 500;
const englishOf = new Map<string, string>();

/** Records a Hebrew text's English (t() does it for every Hebrew text it returns). */
export function rememberEnglish(hebrew: string, english: string): void {
  if (!hebrew || hebrew === english) return;
  const known = englishOf.delete(hebrew); // newest last
  englishOf.set(hebrew, english);
  if (englishOf.size > ENGLISH_KEPT) englishOf.delete(englishOf.keys().next().value as string);
  else if (known) return; // the same texts: the sorted parts still hold
  partsByLength = null;
}

/** The recorded texts long enough to replace inside a message, longest first; rebuilt only when the texts change. */
let partsByLength: string[] | null = null;

/** Below this length a text is replaced only when it's the whole message (a short word could be part of another). */
const MIN_PART = 8;

/** Any Hebrew letter or mark. */
const HEBREW = /\p{Script=Hebrew}/u;

/**
 * A message put back into English: whole, or the Hebrew texts inside it
 * (joined or nested), longest first. Names, server words and anything not
 * recorded stay as they are.
 */
export function toEnglish(text: string): string {
  // Nothing in Hebrew (empty, a number, a name, an English text): as it is, and cheap
  // (t() calls this for every text value in Hebrew, so big tables call it a lot).
  if (!text || !HEBREW.test(text)) return text;
  const whole = englishOf.get(text);
  if (whole !== undefined) return whole;
  let out = text;
  partsByLength ??= [...englishOf.keys()].filter((h) => h.length >= MIN_PART).sort((a, b) => b.length - a.length);
  for (const hebrew of partsByLength) {
    if (out.includes(hebrew)) out = out.split(hebrew).join(englishOf.get(hebrew)!);
  }
  return out;
}

/**
 * One area's texts: `t` (call time) and `useT()` (a component that calls it
 * redraws when the language changes). `he` must have every key of `en`.
 * Convention: each area keeps them in a `<area>.strings.ts` file exporting
 * `strings = defineStrings(en, he)`; a test checks every such file (both
 * languages, every key, the same {placeholders}).
 */
export function defineStrings<K extends string>(en: Record<K, string>, he: Record<K, string>) {
  const t = createTranslator(en, he);
  return {
    en,
    he,
    t,
    useT: () => {
      useLanguage();
      return t;
    },
  };
}
