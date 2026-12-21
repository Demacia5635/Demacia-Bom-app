import { defineStrings } from "../../shared/i18n/language";
import type { PartType } from "../../shared/util/parts/partType";

/** The part types' names (#44), as the extension's picklist shows them. */
export const strings = defineStrings(
  {
    regular: "Regular part",
    standard: "Standard",
    purchased: "Purchased",
  },
  {
    regular: "חלק רגיל",
    standard: "פריט סטנדרטי",
    purchased: "פריט קנוי",
  },
);

/** A part type's name in the language shown (`t`: a fixed language, e.g. English for the CSV). */
export function partTypeLabel(type: PartType, t: (key: PartType) => string = strings.t): string {
  return t(type);
}

