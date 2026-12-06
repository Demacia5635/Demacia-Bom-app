/** What would stop a work order, and the fixes offered for it (bom/problems/). */
import { texts } from "../texts";

/** A placeholder kept left to right inside Hebrew (a name, number or value). */
const v = (name: string) => `⁨{${name}}⁩`;

export const tProblems = texts(
  {
    lookupProblem: [
      "Couldn't read this item's saved data (the server said: {problem}). It's shown from Onshape only; publishing it may fail too.",
      `לא ניתן היה לקרוא את הנתונים השמורים של הפריט (השרת אמר: ${v("problem")}). הוא מוצג מ-Onshape בלבד, וגם הפרסום שלו עלול להיכשל.`,
    ],
    assemblyTag: [" (assembly)", " (הרכבה)"],
    alsoUsedBy: [
      "{number} is also used by {others}. Give each its own catalog number in Onshape",
      `המק״ט ${v("number")} משמש גם את {others}. תנו לכל אחד מק״ט משלו ב-Onshape`,
    ],
    orHint: [", or {hint}.", ", או {hint}."],
    sameNumberHint: [
      'press "Combine anyway" above the table if they are the same part',
      'לחצו על "איחוד בכל זאת" מעל הטבלה אם זה אותו חלק',
    ],
    needMaterial: ["Work orders need a material for made parts.", "הוראות עבודה דורשות חומר לחלקים מיוצרים."],
    needEngineer: ["Work orders need an engineer for made parts.", "הוראות עבודה דורשות מהנדס לחלקים מיוצרים."],
    needEngineerOrDefault: [
      "Work orders need an engineer for made parts (or fill Default engineer when publishing).",
      'הוראות עבודה דורשות מהנדס לחלקים מיוצרים (או מלאו "מהנדס ברירת מחדל" בפרסום).',
    ],
    fixFromName: ["Use {value} (from the name)", `שימוש ב-${v("value")} (מהשם)`],
    fixMaterialOne: ["Use {value} (used by {n} part here)", `שימוש ב-${v("value")} (בשימוש ב-${v("n")} חלק כאן)`],
    fixMaterialMany: ["Use {value} (used by {n} parts here)", `שימוש ב-${v("value")} (בשימוש ב-${v("n")} חלקים כאן)`],
    fixDefaultEngineer: ["Use {value} (Default engineer)", `שימוש ב-${v("value")} (מהנדס ברירת מחדל)`],
  },
  "problems"
);
