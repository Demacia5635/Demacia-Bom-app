/** The BOM page (bom/BomPage.tsx) and its hooks (bom/hooks/): messages, progress, confirms, shortcuts. */
import { texts } from "../texts";

export const tBom = texts(
  {
    // Edits and combining while busy
    editWait: ["Wait until the refresh, publish or loading has finished, then edit again.", "חכו שהרענון, הפרסום או הטעינה יסתיימו, ואז ערכו שוב."],
    combineWait: ["Wait until the refresh, publish or loading has finished, then combine again.", "חכו שהרענון, הפרסום או הטעינה יסתיימו, ואז אחדו שוב."],
    subtreeFailed: ['Couldn\'t load the parts of "{name}": {error}. Press Refresh BOM.', "לא הצלחנו לטעון את החלקים של \"⁨{name}⁩\": ⁨{error}⁩. לחצו על רענון בום."],
    linkCopied: ["Onshape link copied.", "הקישור ל-Onshape הועתק."],
    linkCopyFailed: ["Couldn't copy the onshape link.", "לא הצלחנו להעתיק את הקישור ל-Onshape."],
    assembly: ["Assembly", "מכלול"],

    // Publish ready parts
    publishFailed: ["Publish failed", "הפרסום נכשל"],
    readyStep: ["{i} of {n}: {name}", "⁨{i}⁩ מתוך ⁨{n}⁩: ⁨{name}⁩"],
    readyStepDoing: ["{i} of {n}: {name}, {step}…", "⁨{i}⁩ מתוך ⁨{n}⁩: ⁨{name}⁩, {step}…"],
    readyNotSaved: ['"{name}": not everything was saved ({problem}).', "\"⁨{name}⁩\": לא הכול נשמר (⁨{problem}⁩)."],
    readyFailed: ["Published {ok} of {total} ready parts; {failed} failed. First: {first}", "פורסמו ⁨{ok}⁩ מתוך ⁨{total}⁩ החלקים המוכנים; ⁨{failed}⁩ נכשלו. הראשון: {first}"],
    othersInConsole: [" (the others are in the console)", " (השאר נמצאים בקונסול)"],
    readyDoneOne: ["Published 1 part. The assembly itself wasn't saved: Publish BOM saves its lines and quantities.", "פורסם חלק אחד. המכלול עצמו לא נשמר: פרסום בום שומר את השורות והכמויות שלו."],
    readyDoneMany: ["Published {n} parts. The assembly itself wasn't saved: Publish BOM saves its lines and quantities.", "פורסמו ⁨{n}⁩ חלקים. המכלול עצמו לא נשמר: פרסום בום שומר את השורות והכמויות שלו."],
    readyNotes: ["Not everything was saved: {note} Publish it again to retry.", "לא הכול נשמר: {note} כדי לנסות שוב, פרסמו אותו שוב."],
    serverDownPublish: ["The server is being updated or waking up. Publish when it's back (the banner at the top goes away).", "השרת מתעדכן או מתעורר. פרסמו כשהוא יחזור (כשהבאנר למעלה ייעלם)."],

    // Refresh with edits
    refreshedKeptOne: ["Refreshed. Kept your 1 unpublished edit.", "רוענן. השינוי שלכם שלא פורסם נשמר."],
    refreshedKeptMany: ["Refreshed. Kept your {n} unpublished edits.", "רוענן. ⁨{n}⁩ השינויים שלכם שלא פורסמו נשמרו."],
    discardedOne: ["Discarded 1 edit. Ctrl+Z brings them back.", "שינוי אחד נמחק. Ctrl+Z מחזיר אותו."],
    discardedMany: ["Discarded {n} edits. Ctrl+Z brings them back.", "⁨{n}⁩ שינויים נמחקו. Ctrl+Z מחזיר אותם."],

    // Loading and progress
    waitingContext: ["Waiting for Onshape to provide document context...", "ממתינים לפרטי המסמך מ-Onshape..."],
    loadFailed: ["Couldn't load the BOM", "לא הצלחנו לטעון את הבום"],
    resolvingTree: ["Resolving product tree...", "בונים את עץ המוצר..."],
    readingBom: ["Reading the BOM from Onshape...", "קוראים את הבום מ-Onshape..."],
    itemsProgress: ["{done} of {total} items", "⁨{done}⁩ מתוך ⁨{total}⁩ מרכיבים"],
    refreshingFromOnshape: ["Refreshing from Onshape...", "מרעננים מ-Onshape..."],
    savingToDatabase: ["Saving", "שומרים"],
    uploadingFiles: ["Uploading the files (nothing saved yet)", "מעלים את הקבצים (עדיין לא נשמר כלום)"],
    itemsAtOnce: [" - {n} items at once", " - ⁨{n}⁩ מרכיבים במקביל"],
    problemsCount: ["{n} problems", "⁨{n}⁩ בעיות"],
    stopPublishingButton: ["■ Stop publishing", "■ עצירת הפרסום"],
    savingCantStop: ["Saving… can't stop now", "שומרים… אי אפשר לעצור עכשיו"],
    savedCopyFrom: ["Saved copy from {age}.", "עותק שמור (⁨{age}⁩)."],
    savedCopyNote: [
      "Onshape may have changed since. Publish BOM reloads it first, keeping your edits (or press Refresh BOM).",
      "ייתכן ש-Onshape השתנה מאז. פרסום בום טוען אותו מחדש קודם ושומר על השינויים שלכם (או לחצו על רענון בום).",
    ],
    mirrorAnswersUnknown: [
      "Couldn't load the mirrored-copy answers: mirrored copies may be unchecked",
      "לא ניתן לטעון את התשובות לעותקים משוקפים: ייתכן שלא נבדקו",
    ],

    // Table / Tree
    view: ["View", "תצוגה"],
    table: ["Table", "טבלה"],
    tree: ["Tree", "עץ"],
    treeTitle: [
      "The product tree as a diagram: assemblies as boxes, parts hanging under them (zoom, images)",
      "עץ המוצר כתרשים: מכלולים כתיבות, והחלקים תלויים מתחתם (זום, תמונות)",
    ],
    nothingLoaded: ["Nothing loaded yet: press Refresh BOM.", "עדיין לא נטען כלום: לחצו על רענון בום."],

    // Publish checks
    checkingOnshape: ["Checking Onshape for changes… Your unpublished edits are kept.", "בודקים שינויים ב-Onshape… השינויים שלכם שלא פורסמו נשמרים."],
    checkingNumbers: ["Checking which catalog numbers are already taken...", "בודקים אילו מק״טים כבר תפוסים..."],
    checkingShapes: ["Checking parts' shapes for revision changes…", "בודקים אם צורות החלקים השתנו (לקביעת מהדורת החלק)…"],
    publishBlocked: [
      "Couldn't check Onshape for changes, so this can't be published yet. Close this dialog and try Publish BOM again.",
      "לא הצלחנו לבדוק שינויים ב-Onshape, ולכן אי אפשר לפרסם עדיין. סגרו את החלון ונסו שוב פרסום בום.",
    ],

    // Confirms
    revertTitle: ["Revert all edits?", "לבטל את כל השינויים?"],
    revertMessage: [
      "Every edited cell of {n} items goes back to its saved value (or, for items not saved yet, to what was loaded). You can undo this with {key}.",
      "כל תא שנערך ב-⁨{n}⁩ מרכיבים יחזור לערך השמור שלו (או, במרכיבים שעוד לא נשמרו, למה שנטען). אפשר לבטל זאת עם ⁨{key}⁩.",
    ],
    revertAll: ["Revert all", "חזור בכל השינויים"],
    keepTitle: ["Keep your unpublished edits?", "לשמור על השינויים שלא פורסמו?"],
    keepLeadOne: ["You have unpublished edits to 1 item:", "יש לכם שינויים שלא פורסמו במרכיב אחד:"],
    keepLeadMany: ["You have unpublished edits to {n} items:", "יש לכם שינויים שלא פורסמו ב-⁨{n}⁩ מרכיבים:"],
    andMore: ["…and {n} more", "…ועוד ⁨{n}⁩"],
    keepBody: [
      "Refresh BOM reloads everything from Onshape and puts your edits back. If Onshape changed the same cell, you choose which to keep. Discarding them can be undone with Ctrl+Z.",
      "רענון בום טוען הכול מחדש מ-Onshape ומחזיר את השינויים שלכם. אם Onshape שינה את אותו תא, תבחרו מה לשמור. אפשר לבטל את מחיקת השינויים עם Ctrl+Z.",
    ],
    keepConfirm: ["Refresh, keep my edits", "רענון ושמירת השינויים"],
    discardAndRefresh: ["Discard and refresh", "מחיקת השינויים ורענון"],
    stopTitle: ["Stop publishing?", "לעצור את הפרסום?"],
    stopMessage: ["Nothing is saved yet; the files uploaded so far are deleted.", "עדיין לא נשמר כלום; הקבצים שהועלו עד עכשיו יימחקו."],
    stop: ["Stop", "עצירה"],
    keepPublishing: ["Keep publishing", "המשך הפרסום"],

    // Server status (hooks/useServerStatus.ts)
    serverNoDatabase: ["The server is up, but its database isn't connected.", "השרת פועל, אבל מסד הנתונים שלו לא מחובר."],
    serverNoAnswer: ["The server didn't answer.", "השרת לא ענה."],

    // Keyboard shortcuts help (hooks/shortcuts.ts)
    keysDrag: ["Drag / Shift+click", "גרירה / Shift+לחיצה"],
    keySearch: ["Search the BOM", "חיפוש בבום"],
    keyRefresh: ["Refresh BOM (asks first when there are unpublished edits)", "רענון בום (שואל קודם כשיש שינויים שלא פורסמו)"],
    keyPublish: ["Publish BOM (in the dialog: publish)", "פרסום בום (בחלון: פרסום)"],
    keySelect: [
      "Select cells (several rows: a bar to set Material, Engineer, STL, Parasolid on all)",
      "בחירת תאים (כמה שורות: סרגל לקביעת חומר, מהנדס, STL ו-Parasolid לכולן)",
    ],
    keyCopyPaste: ["Copy / paste selected cells (to and from Excel)", "העתקה / הדבקה של התאים הנבחרים (אל Excel וממנו)"],
    keyFillDown: ["Fill down from the selection's top row", "מילוי כלפי מטה מהשורה העליונה של הבחירה"],
    keyFillAll: ["Put the value into every selected cell (typed, or the active cell's)", "הכנסת הערך לכל התאים הנבחרים (מה שהוקלד, או של התא הפעיל)"],
    keyClear: ["Clear the selected text cells", "ניקוי תאי הטקסט הנבחרים"],
    keyUndo: ["Undo the last table edit (outside a cell's text box)", "ביטול העריכה האחרונה בטבלה (מחוץ לתיבת הטקסט של תא)"],
    keyRedo: ["Redo (also Ctrl+Shift+Z)", "ביצוע מחדש (גם Ctrl+Shift+Z)"],
    keyClose: ["Close a dialog; in the search box, clear it", "סגירת חלון; בתיבת החיפוש: ניקוי שלה"],
    keyHelp: ["Show this list", "הצגת הרשימה הזו"],
  },
  "bomPage"
);
