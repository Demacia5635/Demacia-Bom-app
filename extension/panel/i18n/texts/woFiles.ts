/**
 * Work-order files on Publish BOM (#40, local/WO_FILES.md): the required
 * "file states" step (the user's rule, 2026-12-21: no automatic states) and
 * the drawing export steps.
 */
import { texts } from "../texts";

/** A placeholder kept left to right inside Hebrew (a name, number or value). */
const v = (name: string) => `⁨{${name}}⁩`;

export const tWoFiles = texts(
  {
    // The step (after the saves): one row per changed part that has files.
    statesTitle: ["Work-order files of the parts you changed", "קבצים בפקודות עבודה של החלקים ששיניתם"],
    statesLead: [
      "These parts changed (or got a new drawing), and they have files waiting for a decision (G-code, pictures, drawings). Say what each part's files are now. The publish finishes when every part has an answer.",
      "החלקים האלה השתנו (או קיבלו שרטוט חדש), ויש להם קבצים שממתינים להחלטה (G-code, תמונות, שרטוטים). קבעו מה מצב הקבצים של כל חלק. הפרסום יסתיים כשלכל חלק תהיה תשובה.",
    ],
    stateUpToDate: ["Up to date", "מעודכן"],
    stateOld: ["Old", "ישן"],
    stateObsolete: ["Obsolete", "מיושן"],
    stateUpToDateTitle: ["The files still fit the part as it is now", "הקבצים עדיין מתאימים לחלק כמו שהוא עכשיו"],
    stateOldTitle: ["Can still be made with them, but there's a newer version", "עדיין אפשר לייצר איתם, אבל יש גרסה עדכנית יותר"],
    stateObsoleteTitle: ["Nothing should be made with them", "אסור לייצר איתם שום דבר"],
    applyToAll: ["Apply to all", "החלה על כולם"],
    applyToAllTitle: ["Give every part below this answer (each can still be changed)", "מתן התשובה הזו לכל החלקים למטה (אפשר עדיין לשנות כל אחד)"],
    filesOne: ["1 file: {names}", `קובץ אחד: ${v("names")}`],
    filesMany: ["{n} files: {names}", `${v("n")} קבצים: ${v("names")}`],
    leftOne: ["1 part still needs an answer", "לחלק אחד עדיין חסרה תשובה"],
    leftMany: ["{n} parts still need an answer", `ל-${v("n")} חלקים עדיין חסרה תשובה`],
    // Before Save, when some part's files are Obsolete (Sec): they go to the Google Drive trash
    // (the app no longer lists or restores them; the user's rule, 2026-12-22).
    trashOne: [
      "1 file will move to the Google Drive trash, where it can be recovered for 30 days.",
      "קובץ אחד יועבר לאשפה של Google Drive, ואפשר לשחזר אותו משם במשך 30 יום.",
    ],
    trashMany: [
      "{n} files will move to the Google Drive trash, where they can be recovered for 30 days.",
      `${v("n")} קבצים יועברו לאשפה של Google Drive, ואפשר לשחזר אותם משם במשך 30 יום.`,
    ],
    saveStates: ["Save and finish", "שמירה וסיום"],
    savingStates: ["Saving…", "שומרים…"],
    statesFailed: ["Couldn't save the answers: {error}", `לא ניתן היה לשמור את התשובות: {error}`],
    statesNothingPending: [
      "Some of these files were decided elsewhere meanwhile, so nothing was saved. The list is up to date again: check it and save again.",
      "על חלק מהקבצים האלה כבר הוחלט במקום אחר בינתיים, ולכן שום דבר לא נשמר. הרשימה עודכנה: בדקו אותה ושמרו שוב.",
    ],
    statesDrawingsOnly: [
      "Some parts now have only drawings waiting, and drawings can't be Obsolete, so nothing was saved. The list is up to date again: check it and save again.",
      "לחלק מהחלקים ממתינים עכשיו רק שרטוטים, ושרטוט לא יכול להיות מיושן, ולכן שום דבר לא נשמר. הרשימה עודכנה: בדקו אותה ושמרו שוב.",
    ],
    // Under a part with drawings: why it has no Obsolete, or what Obsolete does to them.
    drawingsNoObsolete: ["Drawings can't be Obsolete: they get a newer version later.", "שרטוט לא יכול להיות מיושן: הוא יקבל גרסה חדשה בהמשך."],
    drawingsBecomeOld: ["If Obsolete, its drawings become Old (drawings get a newer version later).", "אם נבחר מיושן, השרטוטים שלו יסומנו כישנים (שרטוט מקבל גרסה חדשה בהמשך)."],
    statesCheckFailed: [
      "Couldn't check which changed parts have work-order files: {error}. Set their files' states on the website.",
      `לא ניתן היה לבדוק לאילו חלקים ששונו יש קבצים בפקודות עבודה: {error}. קבעו את מצב הקבצים שלהם באתר.`,
    ],
    stepFiles: ["Checking work-order files", "בדיקת קבצים בפקודות עבודה"],
    stepAskStates: ["Waiting for the files' states", "ממתין למצב הקבצים"],

    // Drawings: found by the Catalog No. in a Drawing tab's name (fallback: the part's name).
    stepDrawing: ["Exporting its drawing", "ייצוא השרטוט"],
    drawingFailed: ['Couldn\'t export the drawing of "{name}": {error}', `לא ניתן היה לייצא את השרטוט של "${v("name")}": {error}`],
    drawingsServerOff: [
      "Drawings weren't saved: the server has no folder for production files yet.",
      "השרטוטים לא נשמרו: לשרת עדיין אין תיקייה לקבצי ייצור.",
    ],
    drawingsNeedUpdate: [
      "Drawings weren't exported: this version of the extension can't export them yet.",
      "השרטוטים לא יוצאו: הגרסה הזו של התוסף עדיין לא יכולה לייצא אותם.",
    ],
  },
  "woFiles"
);
