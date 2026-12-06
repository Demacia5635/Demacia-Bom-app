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
import { createTranslator } from "./language";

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
  const en = {} as Record<K, string>;
  const he = {} as Record<K, string>;
  for (const key of Object.keys(pairs) as K[]) {
    en[key] = pairs[key][0];
    he[key] = pairs[key][1];
  }
  const t = createTranslator(en, he) as Translate<K>;
  Object.defineProperty(t, "pairs", { value: pairs });
  allDictionaries.push({ name, pairs });
  return t;
}

/** "one" for 1, else "many" (both keys take {n}). */
export function counted<K extends string>(t: Translate<K>, n: number, one: K, many: K, vars: Record<string, string | number> = {}): string {
  return t(n === 1 ? one : many, { n, ...vars });
}
