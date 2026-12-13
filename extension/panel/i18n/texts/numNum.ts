/** NumNum: automatic catalog numbers (admin only; bom/numnum/). The user's wording, 2026-12-14. */
import { texts } from "../texts";

/** A placeholder kept left to right inside Hebrew (a name, number or value). */
const v = (name: string) => `⁨{${name}}⁩`;

export const tNumNum = texts(
  {
    // The toolbar button.
    button: ["NumNum", "NumNum"],
    buttonTitle: ["Give catalog numbers to the items without one (admin only)", "מתן מק״טים לפריטים בלי מק״ט (למנהל בלבד)"],

    // The dialog.
    title: ["NumNum: automatic catalog numbers", "NumNum: מק״טים אוטומטיים"],
    intro: [
      "Catalog numbers for the items without one, in Onshape's order. Nothing changes until you press Apply. Then they're edits like any other (Undo works), saved on Publish BOM and written to Onshape.",
      "מק״טים לפריטים שאין להם, לפי הסדר ב-Onshape. שום דבר לא משתנה עד שלוחצים על החלה. אחר כך הם שינויים כמו כל שינוי אחר (אפשר לבטל), ונשמרים בפרסום בום ונכתבים ל-Onshape.",
    ],
    startLabel: ["Start of the catalog numbers", "תחילת המק״טים"],
    startHint: [
      "Nothing in this assembly has a catalog number yet. Enter the first 5 digits: the year, the project and the main assembly, like {example}.",
      `לאף פריט בהרכבה הזו אין עדיין מק״ט. הזינו את 5 הספרות הראשונות: השנה, הפרויקט וההרכבה הראשית, למשל ${v("example")}.`,
    ],
    startInvalid: ["Enter it like {example}.", `הזינו כך: ${v("example")}.`],
    conflictsTitle: ["Numbers that can't work ({n})", "מק״טים שלא מתאימים (⁨{n}⁩)"],
    warningsTitle: ["Too deep, or out of numbers ({n})", "עמוק מדי, או שנגמרו המספרים (⁨{n}⁩)"],
    proposedTitle: ["New numbers ({n})", "מק״טים חדשים (⁨{n}⁩)"],
    nothing: ["Every item already has a catalog number.", "לכל הפריטים כבר יש מק״ט."],
    proposedLine: ["{name}: — → {number}", `${v("name")}: — ← ${v("number")}`],
    // The top assembly has no row: only Onshape can change its number (the user approved this text, 2026-12-14).
    topNumber: [
      "The top assembly gets {number}: set it in Onshape, the panel can't change it.",
      `ההרכבה העליונה מקבלת ${v("number")}: הגדירו אותו ב-Onshape, הפאנל לא יכול לשנות אותו.`,
    ],

    // Why a number can't work (numNum's conflict codes).
    notNumber: ['"{number}" isn\'t a catalog number.', `"${v("number")}" הוא לא מק״ט.`],
    wrongProject: ["{actual}- is another project's number; this one is {project}-.", `${v("actual")}- הוא מספר של פרויקט אחר; הפרויקט הזה הוא ${v("project")}-.`],
    differentParents: ["Its number puts it in {implied}, but its assembly is {parent}.", `לפי המק״ט שלו הוא שייך ל-${v("implied")}, אבל ההרכבה שלו היא ${v("parent")}.`],
    doesNotFit: ["{number} doesn't fit in {parent}.", `${v("number")} לא מתאים ל-${v("parent")}.`],
    duplicate: ["{number} is already used by another item.", `${v("number")} כבר משמש פריט אחר.`],

    // A conflict: keep it, or type another number (checked as it's typed).
    keep: ["Keep it", "להשאיר"],
    useAnother: ["Use another number", "מק״ט אחר"],
    suggested: ["Suggested: {number}", `הצעה: ${v("number")}`],
    typedFits: ["Fits.", "מתאים."],
    typedFormat: ["Catalog numbers look like {example}.", `מק״טים נראים כך: ${v("example")}.`],

    // Nesting warnings ({path}: the names from the top, joined with " › ").
    tooDeep: [
      "{path}: too deep. There's room for 3 assembly levels under the project, so this assembly and everything in it get no number. Move it up a level in Onshape.",
      `${v("path")}: עמוק מדי. יש מקום ל-3 רמות של הרכבות מתחת לפרויקט, ולכן ההרכבה הזו וכל מה שבתוכה לא יקבלו מק״ט. העבירו אותה רמה אחת למעלה ב-Onshape.`,
    ],
    noAssemblyDigit: ["{path}: no number left. {parent} already has 9 sub-assemblies.", `${v("path")}: לא נשאר מספר. ל-${v("parent")} כבר יש 9 תת-הרכבות.`],
    noPartNumber: ["{path}: no number left in {parent}.", `${v("path")}: לא נשאר מספר פנוי ב-${v("parent")}.`],

    // Apply.
    applyOne: ["Apply 1 number", "החלת מק״ט אחד"],
    applyMany: ["Apply {n} numbers", "החלת ⁨{n}⁩ מק״טים"],
    appliedOne: ["1 catalog number added. Publish BOM saves it.", "נוסף מק״ט אחד. פרסום בום ישמור אותו."],
    appliedMany: ["{n} catalog numbers added. Publish BOM saves them.", "נוספו ⁨{n}⁩ מק״טים. פרסום בום ישמור אותם."],
  },
  "numNum"
);
