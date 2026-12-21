import { defineStrings } from "../../../shared/i18n/language";

/** What a work order is called (workOrderAddress.ts, #50). */
export const strings = defineStrings(
  {
    numbered: "Work order {n}",
    notNumbered: "Work order (no number yet)",
  },
  {
    numbered: "פקודת עבודה {n}",
    notNumbered: "פקודת עבודה (עוד בלי מספר)",
  },
);
