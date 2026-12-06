import { defineStrings } from "../../i18n/language";
import type { CncProblem } from "./cncRules";

/**
 * Work-order choices as shown (workOrderOptions.ts) and the CNC merge rule's
 * reasons (cncRules.ts). Website only: the server imports those two files and
 * must not import this one (language.ts uses React, which the server's build
 * doesn't install), so it keeps answering with the English texts there.
 */
export const strings = defineStrings(
  {
    // Manufacturing methods
    optManual: "Manual",
    optMilled: "Milled",
    optLathed: "Lathed",
    optCnc: "CNC",
    optPrinted: "Printed",
    optExternallyProduced: "Externally produced",
    optPurchased: "Purchased",
    // Priorities
    optHigh: "High",
    optMedium: "Medium",
    optLow: "Low",
    optUntracked: "Untracked",
    optFinished: "Finished",
    // Statuses (made, then bought)
    optCatnumWritten: "CATNUM Written",
    optInPlanning: "In Planning",
    optManufacturingApproved: "Manufacturing approved",
    optInManufacturing: "In manufacturing",
    optFinishedManufacturing: "Finished Manufacturing",
    optToBuy: "To buy",
    // CNC merge rule (the same English as cncRules.ts)
    cncFewParts: "Pick at least two parts",
    cncMaterial: "Only polycarbonate or aluminum parts can be CNC merged",
    cncMixedMaterials: "Polycarbonate and aluminum parts can't be cut in one CNC run",
    cncSizeUnknown: "Size unknown: publish the BOM again from the extension to save it",
    cncNoCommonThickness: "These parts have no common thickness of 10 mm or less, so they can't be cut in one CNC run",
  },
  {
    optManual: "ידני",
    optMilled: "כרסום",
    optLathed: "חריטה",
    optCnc: "CNC",
    optPrinted: "הדפסה",
    optExternallyProduced: "ייצור חיצוני",
    optPurchased: "נקנה",
    optHigh: "גבוהה",
    optMedium: "בינונית",
    optLow: "נמוכה",
    optUntracked: "לא במעקב",
    optFinished: "הסתיים",
    optCatnumWritten: "מק״ט נכתב",
    optInPlanning: "בתכנון",
    optManufacturingApproved: "אושר לייצור",
    optInManufacturing: "בייצור",
    optFinishedManufacturing: "הייצור הסתיים",
    optToBuy: "לקנות",
    cncFewParts: "בחרו לפחות שני חלקים",
    cncMaterial: "אפשר לאחד ל־CNC רק חלקי פוליקרבונט או אלומיניום",
    cncMixedMaterials: "אי אפשר לחתוך חלקי פוליקרבונט וחלקי אלומיניום באותה ריצת CNC",
    cncSizeUnknown: "המידות לא ידועות: פרסמו שוב את ה־BOM מהתוסף כדי לשמור אותן",
    cncNoCommonThickness: "לחלקים האלה אין עובי משותף של 10 מ״מ או פחות, ולכן אי אפשר לחתוך אותם באותה ריצת CNC",
  }
);

type Key = keyof typeof strings.en;

/** The text of each stored choice (MANUFACTURING_METHODS, PRIORITIES, MADE_STATUSES, BOUGHT_STATUSES). */
export const OPTION_KEYS: Record<string, Key> = {
  Manual: "optManual",
  Milled: "optMilled",
  Lathed: "optLathed",
  CNC: "optCnc",
  Printed: "optPrinted",
  "Externally produced": "optExternallyProduced",
  Purchased: "optPurchased",
  High: "optHigh",
  Medium: "optMedium",
  Low: "optLow",
  Untracked: "optUntracked",
  Finished: "optFinished",
  "CATNUM Written": "optCatnumWritten",
  "In Planning": "optInPlanning",
  "Manufacturing approved": "optManufacturingApproved",
  "In manufacturing": "optInManufacturing",
  "Finished Manufacturing": "optFinishedManufacturing",
  "To buy": "optToBuy",
};

/**
 * A stored method / priority / status as shown, in the language now: Hebrew
 * in Hebrew, else the value itself. Unknown values come back unchanged. For
 * display only: the stored value never changes.
 */
export function optionLabel(value: string): string {
  const key = Object.hasOwn(OPTION_KEYS, value) ? OPTION_KEYS[value] : undefined;
  return key ? strings.t(key) : value;
}

const PROBLEM_KEYS: Record<CncProblem, Key> = {
  fewParts: "cncFewParts",
  material: "cncMaterial",
  mixedMaterials: "cncMixedMaterials",
  sizeUnknown: "cncSizeUnknown",
  noCommonThickness: "cncNoCommonThickness",
};

/** Why parts can't be CNC merged (cncMergeCheck's `problem`), in the language now. */
export const cncProblemText = (problem: CncProblem): string => strings.t(PROBLEM_KEYS[problem]);
