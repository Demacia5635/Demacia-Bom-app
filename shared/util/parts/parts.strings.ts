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
    topNotNumber: "\"{number}\" isn't a catalog number. Catalog numbers look like 2603-1000: change it in Onshape.",
    topMissing: "This assembly has no catalog number. Give it one in Onshape, like 2603-1000 for a main assembly or 2603-0000 for the whole project.",
    topWrongLevel: "\"{number}\" is a sub-assembly's number, but this is the top assembly. Give it a main assembly number like {example}.",
    notNumber: "\"{number}\" isn't a catalog number. Catalog numbers look like 2603-1101: change it in Onshape.",
    missing: "No catalog number. Give it one in Onshape, like 2603-1101.",
    wrongProject: "Made for this project, so its number should start with {project}- (not {actual}-). Only things reused from an earlier year keep their old number.",
    partEndsInZero: "{number} ends in 0, but numbers ending in 0 are for assemblies. Give this part a number ending in 1 to 9.",
    partOutsideRange: "{number} doesn't fit in {label}: the parts in it are numbered {range}. Change the number, or move the part.",
    partInSubRange: "{number} is numbered as a part of sub-assembly {sub} ({subRange}), but it's used directly in {label}. Move it into {sub}, or change its number.",
    assemblyNotEndInZero: "{number} is an assembly, so its number should end in 0, like {example}.",
    tooDeep: "{label} is already at the deepest level, so it can't hold another sub-assembly ({number}). Move {number} one level up in Onshape.",
    wrongLevel: "{number} is numbered at the wrong level: a sub-assembly right inside {label} should be numbered like {example}.",
    subOutsideRange: "{number} doesn't fit in {label}: the sub-assemblies in it are numbered {range}. Change the number, or move the sub-assembly.",
    duplicate: "The catalog number {number} is also used by {others}. Each part and assembly needs its own number.",
    rangeSpan: "{from} to {to}",
  },
  {
    topNotNumber: `"${I}{number}${O}" הוא לא מק״ט. מק״טים נראים כמו ${I}2603-1000${O}: שנו אותו ב־Onshape.`,
    topMissing: `להרכבה הזו אין מק״ט. תנו לה מק״ט ב־Onshape, כמו ${I}2603-1000${O} להרכבה ראשית או ${I}2603-0000${O} לכל הפרויקט.`,
    topWrongLevel: `"${I}{number}${O}" הוא מק״ט של תת־הרכבה, אבל זו ההרכבה העליונה. תנו לה מק״ט של הרכבה ראשית, כמו ${I}{example}${O}.`,
    notNumber: `"${I}{number}${O}" הוא לא מק״ט. מק״טים נראים כמו ${I}2603-1101${O}: שנו אותו ב־Onshape.`,
    missing: `אין מק״ט. תנו לו מק״ט ב־Onshape, כמו ${I}2603-1101${O}.`,
    wrongProject: `זה יוצר לפרויקט הזה, אז המק״ט צריך להתחיל ב־${I}{project}-${O} (לא ${I}{actual}-${O}). רק מה שממוחזר משנה קודמת שומר על המק״ט הישן.`,
    partEndsInZero: `${I}{number}${O} נגמר ב־0, אבל מק״טים שנגמרים ב־0 שמורים להרכבות. תנו לחלק הזה מק״ט שנגמר ב־1 עד 9.`,
    partOutsideRange: `${I}{number}${O} לא מתאים ל־${I}{label}${O}: החלקים שבה ממוספרים {range}. שנו את המק״ט, או העבירו את החלק.`,
    partInSubRange: `${I}{number}${O} ממוספר כחלק של תת־ההרכבה ${I}{sub}${O} ({subRange}), אבל הוא נמצא ישירות ב־${I}{label}${O}. העבירו אותו ל־${I}{sub}${O}, או שנו את המק״ט.`,
    assemblyNotEndInZero: `${I}{number}${O} הוא הרכבה, אז המק״ט שלו צריך להיגמר ב־0, כמו ${I}{example}${O}.`,
    tooDeep: `${I}{label}${O} כבר ברמה העמוקה ביותר, אז אי אפשר לשים בה עוד תת־הרכבה (${I}{number}${O}). העבירו את ${I}{number}${O} רמה אחת למעלה ב־Onshape.`,
    wrongLevel: `${I}{number}${O} ממוספר ברמה הלא נכונה: תת־הרכבה שנמצאת ישירות בתוך ${I}{label}${O} צריכה מק״ט כמו ${I}{example}${O}.`,
    subOutsideRange: `${I}{number}${O} לא מתאים ל־${I}{label}${O}: תתי־ההרכבות שבה ממוספרות {range}. שנו את המק״ט, או העבירו את תת־ההרכבה.`,
    // {others} in Hebrew: the problem's othersHe (otherItemsText, catalogNumbers.ts), e.g. את החלק "A" ואת ההרכבה "B".
    duplicate: `המק״ט ${I}{number}${O} משמש גם {others}. לכל חלק והרכבה צריך מק״ט משלו.`,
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
    // The other items' list in the language shown (a problem made before othersHe existed: its English list).
    others: (getLanguage() === "he" ? v.othersHe : undefined) ?? v.others ?? "",
    range: rangeText(v.rangeFrom, v.rangeTo),
    subRange: rangeText(v.subRangeFrom, v.subRangeTo),
  });
}
