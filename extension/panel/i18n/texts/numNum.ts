/**
 * AutoCATNUM (DEMO), the code's "NumNum": automatic catalog numbers (bom/numnum/),
 * for every signed-in team member (the user's rule, 2026-12-22; nothing changes
 * until Apply, and Publish BOM saves). The user's wording, 2026-12-14 and 2026-12-22.
 * The name stays "AutoCATNUM (DEMO)" in Hebrew too.
 */
import { texts } from "../texts";

/** A placeholder kept left to right inside Hebrew (a name, number or value). */
const v = (name: string) => `⁨{${name}}⁩`;

export const tNumNum = texts(
  {
    // The toolbar button.
    button: ["AutoCATNUM (DEMO)", "AutoCATNUM (DEMO)"],
    buttonTitle: ["Suggest catalog numbers for the items without one (a demo)", "הצעת מק״טים למרכיבים בלי מק״ט (גרסת הדגמה)"],

    // A catalog-number problem's suggestion (numberSuggestions.ts; the user's wording, 2026-12-22): a card's
    // red box and the table cell's tooltip; "Use it" on the card, the row menu and the selection bar in the table.
    suggests: ["AutoCATNUM (DEMO) suggests {number}", `AutoCATNUM (DEMO) מציע ${v("number")}`],
    useIt: ["Use it", "השתמש"],
    useNumber: ["Use {number} (AutoCATNUM DEMO)", `השתמש ב-${v("number")} (AutoCATNUM DEMO)`],

    // The dialog.
    title: ["AutoCATNUM (DEMO): automatic catalog numbers", "AutoCATNUM (DEMO): מק״טים אוטומטיים"],
    // Shown under the intro (the user's wording, 2026-12-22).
    demoHint: [
      "This is a demo: the numbers it suggests might not be 100% accurate. Check them before you apply.",
      "זו גרסת הדגמה: המספרים שהיא מציעה עלולים לא להיות מדויקים ב-100%. בדקו אותם לפני שמחילים.",
    ],
    intro: [
      "Catalog numbers for the items without one, in Onshape's order. Nothing changes until you press Apply. Then they're edits like any other (Undo works), saved on Publish BOM and written to Onshape.",
      "מק״טים למרכיבים שאין להם, לפי הסדר ב-Onshape. שום דבר לא משתנה עד שלוחצים על החלה. אחר כך הם שינויים כמו כל שינוי אחר (אפשר לבטל), ונשמרים בפרסום בום ונכתבים ל-Onshape.",
    ],
    // The Part Studio page's AutoCATNUM (the user's request, 2026-12-22).
    introStudio: [
      "Catalog numbers for this Part Studio's parts without one, in Onshape's order, in the assembly its numbered parts are in. Nothing changes until you press Apply. Then they're written to Onshape at once (a workspace only); Publish saves them.",
      "מק״טים לחלקים בסטודיו הזה שאין להם, לפי הסדר ב-Onshape, במכלול שהחלקים הממוספרים בו שייכים אליו. שום דבר לא משתנה עד שלוחצים על החלה. אז הם נכתבים מיד ל-Onshape (רק בסביבת עבודה), ופרסום ישמור אותם.",
    ],
    startLabel: ["Start of the catalog numbers", "תחילת המק״טים"],
    startHint: [
      "Nothing in this assembly has a catalog number yet. Enter the first 5 digits: the year, the project and the main assembly, like {example}.",
      `לאף מרכיב במכלול הזה אין עדיין מק״ט. הזינו את 5 הספרות הראשונות: השנה, הפרויקט והמכלול, למשל ${v("example")}.`,
    ],
    startInvalid: ["Enter it like {example}.", `הזינו כך: ${v("example")}.`],
    conflictsTitle: ["Numbers that can't work ({n})", "מק״טים שלא מתאימים (⁨{n}⁩)"],
    warningsTitle: ["Too deep, or out of numbers ({n})", "עמוק מדי, או שנגמרו המספרים (⁨{n}⁩)"],
    proposedTitle: ["New numbers ({n})", "מק״טים חדשים (⁨{n}⁩)"],
    nothing: ["Every item already has a catalog number.", "לכל המרכיבים כבר יש מק״ט."],
    proposedLine: ["{name}: — → {number}", `${v("name")}: — ← ${v("number")}`],
    // The top assembly has no row: Apply puts its number in the Publish form, and Publish BOM writes it to Onshape (2026-12-22).
    topNumberOnPublish: [
      "The top assembly gets {number}: Publish BOM writes it to Onshape.",
      `המכלול העליון מקבל ${v("number")}: פרסום בום כותב אותו ל-Onshape.`,
    ],
    // A version tab: the panel can't change the top assembly's number there (the user approved this text, 2026-12-14).
    topNumber: [
      "The top assembly gets {number}: set it in Onshape, the panel can't change it.",
      `המכלול העליון מקבל ${v("number")}: הגדירו אותו ב-Onshape, הפאנל לא יכול לשנות אותו.`,
    ],

    // Why a number can't work (numNum's conflict codes).
    notNumber: ['"{number}" isn\'t a catalog number.', `"${v("number")}" הוא לא מק״ט.`],
    wrongProject: ["{actual}- is another project's number; this one is {project}-.", `${v("actual")}- הוא מספר של פרויקט אחר; הפרויקט הזה הוא ${v("project")}-.`],
    differentParents: ["Its number puts it in {implied}, but its assembly is {parent}.", `לפי המק״ט שלו הוא שייך ל-${v("implied")}, אבל המכלול שלו הוא ${v("parent")}.`],
    doesNotFit: ["{number} doesn't fit in {parent}.", `${v("number")} לא מתאים ל-${v("parent")}.`],
    duplicate: ["{number} is already used by another item.", `${v("number")} כבר משמש מרכיב אחר.`],

    // A conflict: keep it, or type another number (checked as it's typed).
    keep: ["Keep it", "להשאיר"],
    useAnother: ["Use another number", "מק״ט אחר"],
    suggested: ["Suggested: {number}", `הצעה: ${v("number")}`],
    typedFits: ["Fits.", "מתאים."],
    typedFormat: ["Catalog numbers look like {example}.", `מק״טים נראים כך: ${v("example")}.`],

    // Nesting warnings ({path}: the names from the top, joined with " › ").
    tooDeep: [
      "{path}: too deep. There's room for 3 assembly levels under the project, so this assembly and everything in it get no number. Move it up a level in Onshape.",
      `${v("path")}: עמוק מדי. יש מקום ל-3 רמות של מכלולים מתחת למערכת, ולכן המכלול הזה וכל מה שבתוכו לא יקבלו מק״ט. העבירו אותו רמה אחת למעלה ב-Onshape.`,
    ],
    noAssemblyDigit: ["{path}: no number left. {parent} already has 9 sub-assemblies.", `${v("path")}: לא נשאר מספר. ל-${v("parent")} כבר יש 9 תת-מכלולים.`],
    noPartNumber: ["{path}: no number left in {parent}.", `${v("path")}: לא נשאר מספר פנוי ב-${v("parent")}.`],

    // Apply.
    applyOne: ["Apply 1 number", "החלת מק״ט אחד"],
    applyMany: ["Apply {n} numbers", "החלת ⁨{n}⁩ מק״טים"],
    appliedOne: ["1 catalog number added. Publish BOM saves it.", "נוסף מק״ט אחד. פרסום בום ישמור אותו."],
    appliedMany: ["{n} catalog numbers added. Publish BOM saves them.", "נוספו ⁨{n}⁩ מק״טים. פרסום בום ישמור אותם."],
    appliedStudioOne: ["1 catalog number added and sent to Onshape. Publish saves it.", "נוסף מק״ט אחד ונשלח ל-Onshape. פרסום ישמור אותו."],
    appliedStudioMany: ["{n} catalog numbers added and sent to Onshape. Publish saves them.", "נוספו ⁨{n}⁩ מק״טים ונשלחו ל-Onshape. פרסום ישמור אותם."],
  },
  "numNum"
);
