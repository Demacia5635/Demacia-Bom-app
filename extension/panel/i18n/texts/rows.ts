/** Field labels and values in lists of changes, and the notes on edited cells (bom/rows/). */
import { texts } from "../texts";

/** A placeholder kept left to right inside Hebrew (a name, number or value). */
const v = (name: string) => `⁨{${name}}⁩`;

export const tRows = texts(
  {
    labelName: ["Name", "שם"],
    labelCatalogNumber: ["Catalog No.", "מק״ט"],
    labelEngineer: ["Designer", "מתכנן"],
    labelMaterial: ["Material", "חומר"],
    labelPrice: ["Price", "מחיר"],
    labelComments: ["Comments", "הערות"],
    // Part type (bom/rows/partType.ts, #44): the column and its list. The stored values stay regular/standard/purchased.
    labelPartType: ["Part type", "סוג מרכיב"],
    partTypeRegular: ["Regular part", "חלק רגיל"],
    partTypeStandard: ["Standard", "פריט סטנדרטי"],
    partTypePurchased: ["Purchased", "פריט קנוי"],
    // Set on load because the item has a vendor (bom/rows/vendorPurchased.ts, the user's rule 2026-12-22).
    vendorMarkedPurchased: ["Marked purchased: it has a vendor", "סומן כקנוי: יש לו ספק"],
    // The stored engineer "Standard Part" (rowRules STANDARD_PART_ENGINEER) as shown.
    standardPartEngineer: ["Standard item", "פריט סטנדרטי"],
    materialInOnshape: [
      "Also change the material in Onshape's Part Studio. The BOM doesn't change the model.",
      "שנו את החומר גם ב-Part Studio של Onshape. הבום לא משנה את המודל.",
    ],
    filledFromName: ["Filled from the name; saved when you publish.", "מולא מהשם; יישמר בפרסום."],
    revisionShapeChanged: ["{n} (shape changed)", `${v("n")} (הצורה השתנתה)`],
    revisionNextShapeChanged: ["next (shape changed)", "הבאה (הצורה השתנתה)"],
    listAnd: ["{list} and {last}", "{list} ו-{last}"],
  },
  "rows"
);
