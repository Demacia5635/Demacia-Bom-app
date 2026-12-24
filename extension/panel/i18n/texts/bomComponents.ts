/**
 * The BOM view's header, toolbar, table columns, selection bar, row menu and
 * dialogs (extension/panel/bom/components/).
 */
import { texts } from "../texts";

export const tBomUi = texts(
  {
    // BomHeader
    hdrBuild: ["Website {version}build {build}", "האתר {version}build ‏{build}"],
    updateTitle: ["You have {current}. Click to get {latest}.", "מותקנת אצלכם ⁨{current}⁩. לחצו כדי לקבל את ⁨{latest}⁩."],
    updateAvailable: ["Update available: {latest}", "יש עדכון: ⁨{latest}⁩"],
    loadedFrom: ["Loaded from Onshape {age}", "נטען מ-Onshape ⁨{age}⁩"],
    onshapeChanged: ["⟳ Onshape changed since this was loaded.", "⟳ היו שינויים ב-Onshape מאז הטעינה."],
    refreshBom: ["Refresh BOM", "רענון בום"],
    reloadTitle: ["Reload from Onshape ({key})", "טעינה מחדש מ-Onshape ‏({key})"],
    unpublishedHint: [
      "This assembly hasn't been published yet - it's shown straight from Onshape.",
      "המכלול הזה עדיין לא פורסם - הוא מוצג ישירות מ-Onshape.",
    ],
    websiteTitle: ["This assembly's page on the team website (new tab)", "דף המכלול באתר הקבוצה (בלשונית חדשה)"],
    openWebsite: ["Open on the website ↗", "פתיחה באתר ↗"],
    topProblemTitle: [
      "Set the top assembly's catalog number in Onshape (Part number) or in the Publish BOM form",
      "הגדירו את המק״ט של המכלול העליון ב-Onshape או בטופס פרסום בום",
    ],
    topProblemNumber: ["Catalog No. {number}: ", "מק״ט ⁨{number}⁩: "],
    keysLabel: ["Keyboard shortcuts", "קיצורי מקלדת"],
    keysTitle: ["Keyboard shortcuts ({key})", "קיצורי מקלדת ‏({key})"],
    keysButton: ["? Keys", "? מקשים"],
    signOutTitle: ["Signed in as {email}. Sign out of Google in this extension.", "מחוברים בתור ⁨{email}⁩. התנתקות מ-Google בתוסף הזה."],
    signOut: ["Sign out", "התנתקות"],
    refreshTitle: [
      "Reload everything from Onshape (what was published only for fields Onshape doesn't have). Saves nothing; discards edits not published yet. ({key})",
      "טעינה מחדש של הכול מ-Onshape (ממה שפורסם רק שדות שאין ב-Onshape). לא נשמר דבר; שינויים שלא פורסמו נמחקים. ({key})",
    ],
    refreshing: ["Refreshing...", "ברענון..."],
    publishLockedTitle: [
      "The server is being updated or waking up: Publish BOM is off until it's back (see the banner above).",
      "השרת מתעדכן או מתעורר: פרסום בום כבוי עד שיחזור (ראו את ההודעה למעלה).",
    ],
    publishTitle: [
      "Save everything shown, replacing what was published before (data and files), and write edited cells to Onshape ({key})",
      "שמירת כל המוצג במקום מה שפורסם קודם (נתונים וקבצים), וכתיבת התאים שנערכו ל-Onshape ‏({key})",
    ],
    publishing: ["Publishing...", "בפרסום..."],
    publishBomChangesOne: ["Publish BOM ({n} changes)", "פרסום בום (שינוי אחד)"],
    publishBomChangesMany: ["Publish BOM ({n} changes)", "פרסום בום ‏(⁨{n}⁩ שינויים)"],
    publishBom: ["Publish BOM", "פרסום בום"],

    // ServerStatusBadge
    srvChecking: ["Checking…", "בבדיקה…"],
    srvCheckingLabel: ["Checking the server...", "בדיקת השרת..."],
    srvSlow: ["Waking up", "מתעורר"],
    srvSlowLabel: ["The server is slow to answer (probably waking up; up to a minute)", "השרת עונה לאט (כנראה מתעורר; עד דקה)"],
    srvOk: ["Online", "מחובר"],
    srvOkLabel: ["Server and database online", "השרת ומסד הנתונים מחוברים"],
    srvDown: ["Offline", "לא מחובר"],
    srvDownLabel: ["Server not reachable", "אין גישה לשרת"],
    srvChecked: [" · checked {time}", " · נבדק ב-⁨{time}⁩"],
    srvClickAgain: ["Click to check again.", "לחצו כדי לבדוק שוב."],
    srvAria: ["Server: {label}. Click to check again.", "שרת: {label}. לחצו כדי לבדוק שוב."],

    // BomToolbar
    searchPlaceholder: ["Search by name or Catalog No.", "חיפוש לפי שם או מק״ט"],
    searchLabel: ["Search the BOM", "חיפוש בבום"],
    searchTitle: ["Search the BOM ({key}); Esc clears it", "חיפוש בבום ‏({key}); ‏Esc מנקה אותו"],
    undo: ["Undo ({key})", "ביטול פעולה ({key})"],
    redo: ["Redo ({key})", "ביצוע חוזר ({key})"],
    revertAllTitle: [
      "Put every edited cell back to its saved value ({key} undoes it). Each edited row also has a ↺ Revert button.",
      "החזרת כל תא שנערך לערך השמור ({key} מבטל זאת). לכל שורה שנערכה יש גם כפתור ↺ חזור.",
    ],
    revertAll: ["↺ Revert all", "↺ חזור בכל השינויים"],
    problemsGroup: ["Work-order problems", "בעיות לפקודת עבודה"],
    showingMissing: ["Showing only items without a catalog number. Click to show everything.", "מוצגים רק מרכיבים בלי מק״ט. לחצו כדי להציג הכול."],
    showingProblems: ["Showing only parts that would stop a work order. Click to show everything.", "מוצגים רק חלקים שיעצרו פקודת עבודה. לחצו כדי להציג הכול."],
    problemsTitle: [
      "Items with values that would stop a work order (catalog number that fits its assembly and is unique, material, designer). Marked in red; hover a cell for details. Click to show only those parts.",
      "מרכיבים עם ערכים שיעצרו פקודת עבודה (מק״ט ייחודי שמתאים למכלול שלו, חומר, מתכנן). מסומנים באדום; העבירו את העכבר מעל תא לפרטים. לחצו כדי להציג רק אותם.",
    ],
    srProblem: ["problem", "בעיה"],
    srProblems: ["problems", "בעיות"],
    prevProblemTitle: ["Previous problem: scroll to the problem cell before this one", "הבעיה הקודמת: גלילה לתא הבעיה הקודם"],
    prevProblem: ["Previous problem", "הבעיה הקודמת"],
    nextProblemTitle: ["Next problem: scroll to the next problem cell", "הבעיה הבאה: גלילה לתא הבעיה הבא"],
    nextProblem: ["Next problem", "הבעיה הבאה"],
    readyTitle: [
      "Every made item has a valid, unique catalog number that fits its assembly, and every made part a material and a designer",
      "לכל מרכיב מיוצר יש מק״ט תקין וייחודי שמתאים למכלול שלו, ולכל חלק מיוצר יש חומר ומתכנן",
    ],
    ready: ["✓ Ready for a work order", "✓ מוכן לפקודת עבודה"],
    loadingUnmarked: ["Loading the parts of the assembly you unmarked…", "טעינת החלקים של המכלול שסימונו הוסר…"],
    matchOne: ["{n} match", "תוצאה אחת"],
    matchMany: ["{n} matches", "⁨{n}⁩ תוצאות"],
    clearSearchFirst: ["Clear the search first", "נקו קודם את החיפוש"],
    expandAllTitle: ["Show every sub-assembly's contents", "הצגת התוכן של כל תת-מכלול"],
    expandAll: ["Expand all", "הרחבת הכול"],
    collapseAllTitle: ["Show only the top level", "הצגת הרמה העליונה בלבד"],
    collapseAll: ["Collapse all", "כיווץ הכול"],
    hideStdPartsTitle: [
      "Parts whose Part type is Standard or Purchased (screws, bearings...)",
      "חלקים שסוג המרכיב שלהם הוא פריט סטנדרטי או פריט קנוי (ברגים, מסבים...)",
    ],
    hideStdParts: ["Hide bought items ({n})", "הסתרת פריטים קנויים ({n})"],
    hideStdAsmTitle: ["Sub-assemblies whose Part type is Standard or Purchased (motors...), and what's inside them", "תת-מכלולים שסוג המרכיב שלהם הוא פריט סטנדרטי או פריט קנוי (מנועים...), ומה שבתוכם"],
    hideStdAsm: ["Hide bought assemblies ({n})", "הסתרת מכלולים קנויים ({n})"],
    showSizeTitle: [
      "Each made part's size in Onshape (bounding box, longest side first), e.g. a spacer's length. Read from Onshape while this is on.",
      "המידות של כל חלק מיוצר ב-Onshape (התיבה החוסמת, הצלע הארוכה קודם), למשל אורך של ספייסר. נקראות מ-Onshape כל עוד זה מסומן.",
    ],
    showSize: ["Show size", "הצגת מידות"],

    // Table columns
    colAvatar: ["Avatar", "תמונה"],
    colName: ["Name", "שם"],
    colRevert: ["Revert", "חזור"],
    colRevertButton: ["↺ Revert", "↺ חזור"],
    colRevertTitle: ["Put this row back to its saved values (Ctrl+Z undoes it)", "החזרת השורה לערכים השמורים (Ctrl+Z מבטל זאת)"],
    colSize: ["Size", "מידות"],
    colCatalogNo: ["Catalog No.", "מק״ט"],
    revisionNew: ["new", "חדשה"],
    colRevision: ["Revision", "מהדורה"],
    colEngineer: ["Designer", "מתכנן"],
    colQuantity: ["Quantity", "כמות"],
    colMaterial: ["Material", "חומר"],
    colMass: ["Mass (g)", "מסה (גרם)"],
    colPrice: ["Price", "מחיר"],
    colComments: ["Comments", "הערות"],
    colLinks: ["Links", "קישורים"],
    colOpenOnshape: ["Open Onshape", "פתיחה ב-Onshape"],
    colPartType: ["Part type", "סוג מרכיב"],

    // SelectionEditBar
    selSetTitle: ["Set {label} on the selected rows (Enter)", "הגדרת {label} בשורות שנבחרו (Enter)"],
    selSet: ["Set", "הגדרה"],
    selTickTitle: ["Tick {label} on the selected parts", "סימון {label} בחלקים שנבחרו"],
    selUntickTitle: ["Untick {label} on the selected parts", "ביטול הסימון של {label} בחלקים שנבחרו"],
    selBar: ["Edit the selected rows", "עריכת השורות שנבחרו"],
    selRows: ["{n} rows selected", "⁨{n}⁩ שורות נבחרו"],
    selEditable: [" ({n} editable)", " (⁨{n}⁩ ניתנות לעריכה)"],

    // RowMenu
    menuSuggestedFix: ["Suggested fix: {label}", "תיקון מוצע: {label}"],
    menuNoFix: ["No suggested fix for this problem", "אין תיקון מוצע לבעיה הזו"],
    menuCopyLink: ["Copy Onshape link", "העתקת הקישור ל-Onshape"],

    // SameNumberNotice
    sameTitleOne: ["A catalog number is used by more than one item", "מק״ט אחד משמש יותר ממרכיב אחד"],
    sameTitleMany: ["{n} catalog numbers are used by more than one item", "⁨{n}⁩ מק״טים משמשים יותר ממרכיב אחד"],
    sameCopies: [" · {count} parts named {names}: the same part, listed {count} times.", " · ⁨{count}⁩ חלקים בשם ⁨{names}⁩: אותו חלק, מופיע ⁨{count}⁩ פעמים."],
    // {items}: `the part "A" and the assembly "B"` / `את החלק "A" ואת המכלול "B"` (itemsText).
    sameConflict: [
      " · used by {items}, which have different names. Give each its own catalog number in Onshape.",
      " · משמש {items}, עם שמות שונים. תנו לכל אחד מק״ט משלו ב-Onshape.",
    ],
    sameWithAssembly: [
      " · used by {items}. Give each its own catalog number in Onshape.",
      " · משמש {items}. תנו לכל אחד מק״ט משלו ב-Onshape.",
    ],
    sameCombineTitle: ["List them as one part with the total quantity. Saved on Publish BOM.", "הצגתם כחלק אחד עם הכמות הכוללת. נשמר בפרסום בום."],
    sameCombineAnywayTitle: [
      "They are the same part after all: list them as one (one name). Saved on Publish BOM.",
      "בכל זאת מדובר באותו חלק: הצגתם כאחד (שם אחד). נשמר בפרסום בום.",
    ],
    sameCombine: ["Combine", "איחוד"],
    sameCombineAnyway: ["Combine anyway", "איחוד בכל זאת"],
    sameCombineAll: ["Combine all {n} same-name parts", "איחוד כל ⁨{n}⁩ החלקים עם אותו שם"],

    // MirrorQuestion (the user's wording; merge offer, 2026-12-13). {parts}, {kit}, {mirrored}, {original}: each item as
    // mirrorItem (or its quoted name), clickable; {kitName}: the kit's quoted name.
    mirrorTitle: ["Mirrored copies of bought items ({i} of {n})", "עותקים משוקפים של פריטים קנויים (⁨{i}⁩ מתוך ⁨{n}⁩)"],
    mirrorKitQuestion: ["Merge {parts} into one more {kit}?", "לאחד את {parts} לעוד {kit} אחת?"],
    mirrorKitNote: [
      "Yes: they count as one more {kit}, and its parts aren't listed or checked on their own. No: they stay separate parts.",
      "כן: הם ייספרו כעוד {kit} אחת, והחלקים שלה לא יירשמו ולא ייבדקו בנפרד. לא: הם יישארו חלקים נפרדים.",
    ],
    // A mirrored sub-assembly (one item): not in the approved list yet (sent for approval 2026-12-13).
    mirrorKitQuestionOne: ["Merge {parts} into {kit} (one more {kitName})?", "לאחד את {parts} עם {kit} (עוד {kitName} אחת)?"],
    mirrorKitNoteOne: [
      "Yes: it counts as one more {kit}. No: it stays a separate bought assembly.",
      "כן: הוא ייספר כעוד {kit} אחת. לא: הוא יישאר מכלול קנוי נפרד.",
    ],
    mirrorMarkedStandard: ["Set to Standard: a mirrored copy of a bought item", "הוגדר כפריט סטנדרטי: עותק משוקף של פריט קנוי"],
    // The Part type cell of a mirrored copy or its original: they share it (the user's rule, 2026-12-22).
    mirrorAlsoChanges: ["Also changes {names}", "משנה גם את {names}"],
    mirrorPartQuestion: ["Merge {mirrored} into {original}?", "לאחד את {mirrored} עם {original}?"],
    // An item in the question and the answers list: its catalog number, then its name (the user's format, 2026-12-13);
    // without a number, its quoted name. Same or close names add where each one is: mirrorPlace.
    mirrorItem: ["{number} ({name})", "{number} ({name})"],
    mirrorPlace: ["[{place}]", "[{place}]"],
    mirrorPlaceRow: ["row {n}", "שורה ⁨{n}⁩"],
    mirrorPlaceIn: ["in {parent}", "בתוך {parent}"],
    mirrorShowItem: ["Show it in the BOM", "הצגה בבום"],
    // The rows of the question shown, tagged in the table.
    mirrorTagCopy: ["copy", "עותק"],
    mirrorTagOriginal: ["original", "מקור"],
    mirrorPartNote: [
      "Yes: one row, with the quantities added. No: it stays a separate part, and you won't be asked again in this assembly.",
      "כן: שורה אחת, עם הכמויות יחד. לא: הוא יישאר חלק נפרד, ולא תישאלו עליו שוב במכלול הזה.",
    ],
    mirrorYes: ["Merge", "איחוד"],
    mirrorNo: ["Keep separate", "להשאיר נפרד"],
    mirrorLater: ["Later", "אחר כך"],
    mirrorLaterTitle: ["Ask again the next time this assembly is opened.", "לשאול שוב בפעם הבאה שהמכלול ייפתח."],
    mirrorSaved: ["Saved for everyone, in this assembly only.", "נשמר לכולם, במכלול הזה בלבד."],
    mirrorSaveFailed: ["Couldn't save the answer", "לא ניתן היה לשמור את התשובה"],
    // MirrorAnswersList: every answer in this assembly, each can be taken back (the user's wording, 2026-12-13).
    // Undo / Skip in the card (shaped like the table's Undo / Redo; the user's wording, 2026-12-13).
    mirrorUndoLast: ["Undo: take back the last answer and ask it again", "ביטול: ביטול התשובה האחרונה, והשאלה תישאל שוב"],
    mirrorSkip: ["Skip: go to the next question (this one is asked again after the others)", "דילוג: מעבר לשאלה הבאה (השאלה הזו תישאל שוב אחרי האחרות)"],
    mirrorSavedCountOne: ["1 answer saved for mirrored copies in this assembly.", "תשובה אחת על עותקים משוקפים נשמרה במכלול הזה."],
    mirrorSavedCountMany: ["{n} answers saved for mirrored copies in this assembly.", "⁨{n}⁩ תשובות על עותקים משוקפים נשמרו במכלול הזה."],
    mirrorAnswersTitle: ["Answers in this assembly", "התשובות במכלול הזה"],
    mirrorAnswerLine: ["{mirrored} → {original}: {answer}", "{mirrored} ← {original}: {answer}"],
    mirrorMerged: ["Merged", "מוזג"],
    mirrorKeptSeparate: ["Kept separate", "נשאר נפרד"],
    mirrorTakeBack: ["Take back", "ביטול התשובה"],
    mirrorTakeBackTitle: ["The question will be asked again.", "השאלה תישאל שוב."],
    mirrorTakenBack: ["Answer taken back: the question will be asked again.", "התשובה בוטלה: השאלה תישאל שוב."],
    mirrorItemGone: ["an item no longer in this assembly", "מרכיב שכבר לא במכלול הזה"],
    mirrorTakeBackFailed: ["Couldn't take back the answer", "לא ניתן היה לבטל את התשובה"],

    // ShortcutsHelp, PublishCheckingModal
    closeEsc: ["Close (Esc)", "סגירה (Esc)"],
    checkingOnshape: ["Checking Onshape for changes", "בדיקת שינויים ב-Onshape"],
    stepDone: ["Done", "הושלם"],

    // EditConflictsModal
    ecLabel: ["Edits that clash with Onshape", "שינויים שמתנגשים עם Onshape"],
    ecTitleBefore: ["Names and materials that differ from Onshape", "שמות וחומרים ששונים מ-Onshape"],
    ecTitle: ["Kept your edits. Some clash with Onshape", "השינויים שלכם נשמרו. חלקם מתנגשים עם Onshape"],
    ecLeadBefore: [
      "Before publishing, the BOM was read from Onshape again. These names and materials differ from Onshape's; choose which to publish:",
      "לפני הפרסום הבום נקרא שוב מ-Onshape. השמות והחומרים האלה שונים מאלה שב-Onshape; בחרו מה לפרסם:",
    ],
    ecLead: ["Refresh BOM put your unpublished edits back on the fresh data. Check these:", "רענון בום החזיר את השינויים שלא פורסמו אל הנתונים החדשים. בדקו את אלה:"],
    ecDiffers: ["Differs from Onshape ({n})", "שונה מ-Onshape ‏({n})"],
    ecSameCell: ["Onshape changed the same cell ({n})", "אותו תא שונה גם ב-Onshape ‏({n})"],
    ecApplyAll: ["Apply to all", "החלה על הכול"],
    ecKeepAll: ["Keep mine for all", "הערכים שלי בכולם"],
    ecTakeAll: ["Take Onshape's for all", "הערכים של Onshape בכולם"],
    ecKeep: ["Keep mine: {value}", "להשאיר את שלי: ⁨{value}⁩"],
    ecTake: ["Take Onshape's: {value}", "לקחת את של Onshape: ⁨{value}⁩"],
    ecGone: ["No longer in the assembly ({n})", "כבר לא במכלול ({n})"],
    ecGoneTail: [": these edits couldn't be kept.", ": לא ניתן היה לשמור את השינויים האלה."],
    ecContinue: ["Continue to Publish", "המשך לפרסום"],
    ecDone: ["Done", "סיום"],

    // PublishedElsewhereCover
    elsewhereThisAssembly: ["This assembly", "המכלול הזה"],
    elsewhereLabel: ["Published from another workspace", "פורסם מסביבת עבודה אחרת"],
    elsewhereText: [
      "{who} was already published from another workspace or version of this Onshape document. It is kept for one workspace only: publish it from the workspace it was first published from.",
      "⁨{who}⁩ כבר פורסם מסביבת עבודה או גרסה אחרת של מסמך ה-Onshape הזה. הוא נשמר לסביבת עבודה אחת בלבד: פרסמו אותו מסביבת העבודה שממנה פורסם לראשונה.",
    ],
    elsewhereOpen: ["Open the published workspace ↗", "פתיחת סביבת העבודה שפורסמה ↗"],

    // PublishBomModel
    pbLeadUpdate: [
      "Saves the assembly and everything in it as shown, replacing the saved data. Thumbnails, STL and Parasolid files are exported again and the old copies are deleted from Drive. Edited cells are also written to Onshape.",
      "שומר את המכלול וכל מה שבתוכו כפי שהם מוצגים, במקום הנתונים השמורים. התמונות הממוזערות וקובצי ה-STL וה-Parasolid מיוצאים שוב, והעותקים הישנים נמחקים מ-Drive. התאים שנערכו נכתבים גם ל-Onshape.",
    ],
    pbLeadNew: [
      "Saves the assembly and everything in it, with thumbnails, STL and Parasolid files. Edited cells are also written to Onshape.",
      "שומר את המכלול וכל מה שבתוכו, עם תמונות ממוזערות וקובצי STL ו-Parasolid. התאים שנערכו נכתבים גם ל-Onshape.",
    ],
    pbCatalogNumber: ["Catalog No.", "מק״ט"],
    pbDefaultEngineer: ["Default designer", "מתכנן ברירת מחדל"],
    pbNamePlaceholder: ["Assembly name", "שם המכלול"],
    pbCatalogPlaceholder: ["e.g. 1234-A", "למשל 1234-A"],
    pbCommentsPlaceholder: ["Anything worth noting", "כל דבר שכדאי לציין"],
    pbEngineerPlaceholder: ["For new items without one; saved items keep theirs", "למרכיבים חדשים בלי מתכנן; מרכיבים שמורים שומרים את שלהם"],
    pbCatalogRequired: ["Required: the assembly needs a catalog number to publish.", "חובה: למכלול צריך מק״ט כדי לפרסם."],
    pbCheckingShapes: ["Checking parts' shapes for revision changes…", "בדיקת הצורות של החלקים לשינויי מהדורה…"],
    pbChanges: ["Changes ({n})", "שינויים ({n})"],
    pbChangesTail: [": what Publish will write, old value → new value", ": מה שהפרסום יכתוב, ערך ישן ← ערך חדש"],
    pbArrow: ["→", "←"],
    pbMore: ["+{n} more", "+⁨{n}⁩ נוספים"],
    pbPreviewLabel: ["What this publish will do", "מה הפרסום הזה יעשה"],
    pbItem: ["item", "מרכיב"],
    pbItems: ["items", "מרכיבים"],
    pbNewItems: [" ({n} new)", " (⁨{n}⁩ חדשים)"],
    pbEditedCell: ["edited cell", "תא שנערך"],
    pbEditedCells: ["edited cells", "תאים שנערכו"],
    pbFiles: ["Files: {stl} STL, {parasolid} Parasolid, plus thumbnails", "קבצים: ⁨{stl} STL⁩, ⁨{parasolid} Parasolid⁩ ותמונות ממוזערות"],
    pbNotExported: [" - {n} not exported yet", " - ⁨{n}⁩ עוד לא יוצאו"],
    pbDeleteOne: ["{n} unticked file will be deleted from Drive", "קובץ אחד שסימונו הוסר יימחק מ-Drive"],
    pbDeleteMany: ["{n} unticked files will be deleted from Drive", "⁨{n}⁩ קבצים שסימונם הוסר יימחקו מ-Drive"],
    pbPreviewNote: [
      "Files of models that haven't changed since the last publish are kept, not exported again.",
      "קבצים של מודלים שלא השתנו מאז הפרסום האחרון נשמרים ולא מיוצאים שוב.",
    ],
    pbChecksLabel: ["Catalog numbers to check before publishing", "מק״טים לבדיקה לפני הפרסום"],
    pbChecksTitle: ["Catalog numbers", "מק״טים"],
    pbMissingOne: ["1 item has no catalog number. Fill it in to publish.", "למרכיב אחד אין מק״ט. מלאו אותו כדי לפרסם."],
    pbMissingMany: ["{n} items have no catalog number. Fill them in to publish.", "ל-⁨{n}⁩ מרכיבים אין מק״ט. מלאו אותם כדי לפרסם."],
    pbShowThem: ["Show them", "הצגתם"],
    pbCheckingDb: ["Checking which catalog numbers are already taken...", "בודקים אילו מק״טים כבר תפוסים..."],
    pbAckCombine: ["Combine these and publish", "לאחד אותם ולפרסם"],
    pbAckAnyway: ["I understand, publish anyway", "הבנתי, לפרסם בכל זאת"],
    pbUploading: ["Uploading the files. Nothing is saved yet.", "העלאת הקבצים. עדיין לא נשמר דבר."],
    pbSavingDb: ["Saving…", "שומרים…"],
    pbStop: ["■ Stop publishing", "■ עצירת הפרסום"],
    pbCantStop: ["Saving… can't stop now", "בשמירה… אי אפשר לעצור עכשיו"],
    pbProgress: ["{done} of {total} done", "⁨{done}⁩ מתוך ⁨{total}⁩ הושלמו"],
    pbAtOnce: [" - {n} at once", " - ⁨{n}⁩ במקביל"],
    pbAllDone: ["All {n} items done", "כל ⁨{n}⁩ המרכיבים הושלמו"],
    pbProblemOne: ["{n} problem", "בעיה אחת"],
    pbProblemMany: ["{n} problems", "⁨{n}⁩ בעיות"],
    pbReadySummaryOne: ["Publish ready parts: {n} part with nothing to check", "פרסום חלקים מוכנים: חלק אחד שאין בו מה לבדוק"],
    pbReadySummaryMany: ["Publish ready parts: {n} parts with nothing to check", "פרסום חלקים מוכנים: ⁨{n}⁩ חלקים שאין בהם מה לבדוק"],
    pbReadyText: [
      "Saves only these parts, each as its own Publish would. The assembly itself (its lines, quantities and sub-assemblies) isn't saved: use Publish for that. Every assembly that already uses them shows their new values.",
      "שומר רק את החלקים האלה, כל אחד כמו בפרסום שלו. המכלול עצמו (השורות, הכמויות ותתי-המכלולים) לא נשמר: לשם כך השתמשו בפרסום. כל מכלול שכבר משתמש בהם יציג את הערכים החדשים.",
    ],
    pbLeftAsIs: ["Left as they are ({n}): {names}.", "נשארים כמו שהם (⁨{n}⁩): ⁨{names}⁩."],
    pbPublishingReady: ["Publishing ready parts: {status}", "פרסום חלקים מוכנים: {status}"],
    pbReadyButtonTitle: [
      "Save only the parts with nothing to check; the assembly itself isn't saved",
      "שמירת החלקים שאין בהם מה לבדוק בלבד; המכלול עצמו לא נשמר",
    ],
    pbReadyButton: ["Publish ready parts ({n})", "פרסום חלקים מוכנים ({n})"],
    pbPublishTitle: ["Publish ({key})", "פרסום ({key})"],
    pbPublish: ["Publish", "פרסום"],
    pbCombinePublish: ["Combine and publish", "איחוד ופרסום"],
  },
  "bomComponents"
);
