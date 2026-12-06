import { defineStrings, getLanguage, isolate } from "../../i18n/language";
import type { CatalogProblem } from "./catalogNumbers";

// Values kept whole (left to right) inside the Hebrew sentences.
const I = "\u2068";
const O = "\u2069";

/**
 * The catalog-number problems (catalogNumbers.ts), by code. The English is
 * the same as each problem's `message`; catalogNumbers.ts itself doesn't
 * import this file (the server imports it, and this one needs React).
 */
export const strings = defineStrings(
  {
    topNotNumber: "\"{number}\" isn't a catalog number like 2603-1000 (AABB-CDEF).",
    topMissing: "The top assembly needs a catalog number like 2603-1000 (AABB-C000) or 2603-0000.",
    topWrongLevel: "The top assembly should be AABB-0000 (whole project) or AABB-C000 (main assembly), e.g. {example}; \"{number}\" isn't.",
    notNumber: "\"{number}\" isn't a catalog number like 2603-1101 (AABB-CDEF).",
    missing: "Needs a catalog number like 2603-1101 (AABB-CDEF).",
    wrongProject: "Made for this project, so it should start with {project}- (not {actual}-), unless it's reused from an earlier year.",
    partEndsInZero: "{number} ends in 0, which is for assemblies; part numbers end in 1-9.",
    partOutsideRange: "{number} doesn't belong in {label}: its parts are numbered {range}.",
    partInSubRange: "{number} is in the numbers of sub-assembly {sub} ({subRange}), but it's used directly in {label}.",
    assemblyNotEndInZero: "{number} doesn't end in 0; assembly numbers end in 0 (e.g. {example}).",
    tooDeep: "{label} is already the deepest assembly level (AABB-CDE0), so it can't hold the sub-assembly {number}.",
    wrongLevel: "{number} should be one level below {label}, like {example}.",
    subOutsideRange: "{number} doesn't belong in {label}: its sub-assemblies are numbered {range}.",
    duplicate: "{number} is also used by {others}; each item needs its own number.",
    rangeSpan: "{from} to {to}",
  },
  {
    topNotNumber: `"${I}{number}${O}" הוא לא מק״ט בפורמט כמו ${I}2603-1000 (AABB-CDEF)${O}.`,
    topMissing: `להרכבה העליונה צריך מק״ט כמו ${I}2603-1000 (AABB-C000)${O} או ${I}2603-0000${O}.`,
    topWrongLevel: `ההרכבה העליונה צריכה להיות ${I}AABB-0000${O} (כל הפרויקט) או ${I}AABB-C000${O} (הרכבה ראשית), למשל ${I}{example}${O}; "${I}{number}${O}" לא כזה.`,
    notNumber: `"${I}{number}${O}" הוא לא מק״ט בפורמט כמו ${I}2603-1101 (AABB-CDEF)${O}.`,
    missing: `חסר מק״ט בפורמט כמו ${I}2603-1101 (AABB-CDEF)${O}.`,
    wrongProject: `זה יוצר לפרויקט הזה, אז המק״ט צריך להתחיל ב־${I}{project}-${O} (לא ${I}{actual}-${O}), אלא אם הוא ממוחזר משנה קודמת.`,
    partEndsInZero: `${I}{number}${O} נגמר ב־0, וזה שמור להרכבות; מק״טים של חלקים נגמרים ב־1 עד 9.`,
    partOutsideRange: `${I}{number}${O} לא שייך ל־${I}{label}${O}: החלקים שלה ממוספרים {range}.`,
    partInSubRange: `${I}{number}${O} נמצא בטווח של תת־ההרכבה ${I}{sub}${O} ({subRange}), אבל הוא משמש ישירות ב־${I}{label}${O}.`,
    assemblyNotEndInZero: `${I}{number}${O} לא נגמר ב־0; מק״טים של הרכבות נגמרים ב־0 (למשל ${I}{example}${O}).`,
    tooDeep: `${I}{label}${O} כבר ברמת ההרכבה העמוקה ביותר (${I}AABB-CDE0${O}), אז אי אפשר לשים בה את תת־ההרכבה ${I}{number}${O}.`,
    wrongLevel: `${I}{number}${O} צריך להיות רמה אחת מתחת ל־${I}{label}${O}, כמו ${I}{example}${O}.`,
    subOutsideRange: `${I}{number}${O} לא שייך ל־${I}{label}${O}: תתי־ההרכבות שלה ממוספרות {range}.`,
    duplicate: `${I}{number}${O} משמש גם את ${I}{others}${O}; לכל פריט צריך מק״ט משלו.`,
    rangeSpan: `${I}{from}${O} עד ${I}{to}${O}`,
  }
);

/** A range's text from its ends ("2603-11xx", or "2603-111x to 2603-112x"). */
const rangeText = (from = "", to = "") => (to ? strings.t("rangeSpan", { from, to }) : getLanguage() === "he" && from ? isolate(from) : from);

/**
 * A catalog-number problem in the language shown (its English `message` for
 * a code this file doesn't know).
 */
export function catalogProblemText(problem: Pick<CatalogProblem, "code" | "vars" | "message">): string {
  const code = problem.code as keyof typeof strings.en;
  if (!problem.code || !(code in strings.en) || code === "rangeSpan") return problem.message;
  const v = problem.vars ?? {};
  return strings.t(code, {
    ...v,
    range: rangeText(v.rangeFrom, v.rangeTo),
    subRange: rangeText(v.subRangeFrom, v.subRangeTo),
  });
}
