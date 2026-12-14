/** What would stop a work order, and the fixes offered for it (bom/problems/). */
import { texts } from "../texts";

/** A placeholder kept left to right inside Hebrew (a name, number or value). */
const v = (name: string) => `⁨{${name}}⁩`;

export const tProblems = texts(
  {
    lookupProblem: [
      "Couldn't load what was published for this item, so it's shown from Onshape only. Press Refresh BOM; if this stays, publishing it may fail. {problem}",
      "לא ניתן היה לטעון את מה שפורסם למרכיב הזה, ולכן הוא מוצג מ-Onshape בלבד. לחצו על רענון בום; אם זה נשאר, הפרסום שלו עלול להיכשל. {problem}",
    ],
    // {others}: `the part "A" and the assembly "B"` / `את החלק "A" ואת המכלול "B"` (itemsText).
    alsoUsedBy: [
      "The catalog number {number} is also used by {others}. Give each its own catalog number in Onshape",
      `המק״ט ${v("number")} משמש גם {others}. תנו לכל אחד מק״ט משלו ב-Onshape`,
    ],
    orHint: [", or {hint}.", ", או {hint}."],
    sameNumberHint: [
      'press "Combine anyway" above the table if they are the same part',
      'לחצו על "איחוד בכל זאת" מעל הטבלה אם זה אותו חלק',
    ],
    mirrorPending: ["Mirrored copy: answer the question above", "עותק משוקף: ענו על השאלה למעלה"],
    needMaterial: ["Add a material: a work order needs one for every part we make.", "הוסיפו חומר: פקודת עבודה צריכה חומר לכל חלק שאנחנו מייצרים."],
    needEngineer: ["Add an engineer: a work order needs one for every part we make.", "הוסיפו מהנדס: פקודת עבודה צריכה מהנדס לכל חלק שאנחנו מייצרים."],
    needEngineerOrDefault: [
      "Add an engineer, or fill in Default engineer when you publish: a work order needs one for every part we make.",
      'הוסיפו מהנדס, או מלאו "מהנדס ברירת מחדל" בפרסום: פקודת עבודה צריכה מהנדס לכל חלק שאנחנו מייצרים.',
    ],
    fixFromName: ["Use {value} (from the name)", `שימוש ב-${v("value")} (מהשם)`],
    fixMaterialOne: ["Use {value} (used by {n} part here)", `שימוש ב-${v("value")} (בשימוש ב-${v("n")} חלק כאן)`],
    fixMaterialMany: ["Use {value} (used by {n} parts here)", `שימוש ב-${v("value")} (בשימוש ב-${v("n")} חלקים כאן)`],
    fixDefaultEngineer: ["Use {value} (Default engineer)", `שימוש ב-${v("value")} (מהנדס ברירת מחדל)`],
  },
  "problems"
);
