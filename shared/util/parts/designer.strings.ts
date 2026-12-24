/**
 * The Designer column's words (producer.ts decides which): the website and
 * the extension panel. Not for the server (this needs the language code).
 */
import { defineStrings } from "../../i18n/language";
import { shownDesigner, STANDARD_PART_ENGINEER, type DesignerFields } from "./producer";

export const strings = defineStrings(
  {
    standardItem: "Standard Item",
    // The boss may rename it: this is the one place (with the Hebrew below).
    genericPurchased: "Generic Purchased Item",
  },
  {
    standardItem: "פריט סטנדרטי",
    genericPurchased: "פריט קנוי כללי",
  }
);

/**
 * The Designer text of a record or row (shownDesigner): its producer for a
 * purchased item, "Standard Item" for a standard one, else its designer.
 * `english`: English whatever the page's language (CSV, PDF).
 */
export function designerText(record: DesignerFields, english = false): string {
  const word = (key: "standardItem" | "genericPurchased") => (english ? strings.en[key] : strings.t(key));
  const shown = shownDesigner(record);
  switch (shown.kind) {
    case "standard":
      return word("standardItem");
    case "genericPurchased":
      return word("genericPurchased");
    case "producer":
      return shown.name;
    case "designer":
      // A regular record holding the stored standard designer still reads as the item term.
      return shown.name === STANDARD_PART_ENGINEER ? word("standardItem") : shown.name;
  }
}
