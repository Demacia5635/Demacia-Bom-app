/** Field labels and values in lists of changes, and the notes on edited cells (bom/rows/). */
import { texts } from "../texts";

/** A placeholder kept left to right inside Hebrew (a name, number or value). */
const v = (name: string) => `⁨{${name}}⁩`;

export const tRows = texts(
  {
    labelName: ["Name", "שם"],
    labelDescription: ["Description", "תיאור"],
    labelCatalogNumber: ["Catalog No.", "מק״ט"],
    labelEngineer: ["Engineer", "מהנדס"],
    labelMaterial: ["Material", "חומר"],
    labelPrice: ["Price", "מחיר"],
    labelComments: ["Comments", "הערות"],
    labelMarkedStandard: ["Standard part", "חלק סטנדרטי"],
    materialInOnshape: [
      "Also change the material in Onshape's Part Studio. The BOM doesn't change the model.",
      "שנו את החומר גם ב-Part Studio של Onshape. ה-BOM לא משנה את המודל.",
    ],
    filledFromName: ["Filled from the name; saved when you publish.", "מולא מהשם; יישמר בפרסום."],
    revisionShapeChanged: ["{n} (shape changed)", `${v("n")} (הצורה השתנתה)`],
    revisionNextShapeChanged: ["next (shape changed)", "הבאה (הצורה השתנתה)"],
    listAnd: ["{list} and {last}", "{list} ו-{last}"],
  },
  "rows"
);
