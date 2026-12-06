/** Publishing: its steps, results and errors (bom/publish/). */
import { texts } from "../texts";

/** A placeholder kept left to right inside Hebrew (a name, number or value). */
const v = (name: string) => `⁨{${name}}⁩`;

export const tPublish = texts(
  {
    // publishErrors.ts
    retry: ["Press Publish BOM again to retry.", "לחצו שוב על פרסום BOM כדי לנסות שוב."],
    retryPart: ["Publish it again to retry.", "פרסמו אותו שוב כדי לנסות שוב."],
    onshapeRateLimited: ["Onshape is limiting how many requests we send.", "Onshape מגביל את מספר הבקשות שאנחנו שולחים."],
    waitThen: ["Wait a minute, then {retry}", "חכו דקה, ואז {retry}"],
    onshapeUnreachable: ["Onshape could not be reached.", "לא ניתן היה להתחבר ל-Onshape."],
    checkConnectionThen: ["Check your internet connection, then {retry}", "בדקו את החיבור לאינטרנט, ואז {retry}"],
    onshapeRefused: ["Onshape refused the request (no permission).", "Onshape סירב לבקשה (אין הרשאה)."],
    onshapeRefusedNext: [
      "Make sure you are signed in to Onshape in this browser and can edit this document, then publish again.",
      "ודאו שאתם מחוברים ל-Onshape בדפדפן הזה ושיש לכם הרשאה לערוך את המסמך, ואז פרסמו שוב.",
    ],
    onshapeNotFound: [
      "Onshape could not find an item: it may have been deleted, moved or changed since the BOM was loaded.",
      "Onshape לא מצא פריט: ייתכן שהוא נמחק, הועבר או השתנה מאז שה-BOM נטען.",
    ],
    refreshBomThen: ["Press Refresh BOM, then publish again.", "לחצו על רענון BOM, ואז פרסמו שוב."],
    refreshThen: ["Press Refresh, then publish again.", "לחצו על רענון, ואז פרסמו שוב."],
    savedSameMoment: ["Someone else saved the same item at the same moment.", "מישהו אחר שמר את אותו פריט באותו רגע."],
    serverNotFound: ["The BOM server could not find a saved record.", "שרת ה-BOM לא מצא רשומה שמורה."],
    serverUnreachable: [
      "The BOM server could not be reached (you may be offline, or it may be starting up).",
      "לא ניתן היה להתחבר לשרת ה-BOM (ייתכן שאין חיבור לאינטרנט, או שהשרת עולה כרגע).",
    ],
    checkConnectionWaitThen: ["Check your internet connection, wait a few seconds, then {retry}", "בדקו את החיבור לאינטרנט, חכו כמה שניות, ואז {retry}"],

    // Buttons named in messages
    refreshBomButton: ["Refresh BOM", "רענון BOM"],
    refreshButton: ["Refresh", "רענון"],

    // publishPart.ts
    onlyParts: ["Only parts are published here.", "כאן מפרסמים רק חלקים."],
    newerOne: [
      'Not published: someone published "{name}" after it was loaded, so publishing now would overwrite their changes. Nothing was changed. Press {button}, then publish again.',
      `לא פורסם: מישהו פרסם את "${v("name")}" אחרי שהוא נטען, ופרסום עכשיו היה דורס את השינויים שלו. שום דבר לא השתנה. לחצו על {button}, ואז פרסמו שוב.`,
    ],
    partFailed: ['"{name}" wasn\'t published: it failed while {step}: {error}', `"${v("name")}" לא פורסם: הוא נכשל בזמן {step}: {error}`],
    movingFiles: ["Moving the new files to their folders: {error}", "העברת הקבצים החדשים לתיקיות שלהם: {error}"],

    // Steps (shown in the progress, and as "failed while …")
    stepModels: ["Checking which models changed", "בדיקה אילו מודלים השתנו"],
    stepNewer: ["Checking for a newer publish", "בדיקה אם יש פרסום חדש יותר"],
    stepNewerMany: ["Checking for newer publishes", "בדיקה אם יש פרסומים חדשים יותר"],
    stepTidy: ["Tidying the files on Drive", "סידור הקבצים ב-Drive"],
    stepStarting: ["Starting", "מתחיל"],
    stepWriteOnshape: ["Writing edits to Onshape", "כתיבת השינויים ל-Onshape"],
    stepThumbnail: ["Making its thumbnail", "יצירת התמונה הממוזערת"],
    stepSaveDb: ["Saving to the database", "שמירה במסד הנתונים"],
    stepSaveStandard: ["Saving as a standard part", "שמירה כחלק סטנדרטי"],
    stepRemoveStandard: ["Removing its standard-part record", "הסרת רשומת החלק הסטנדרטי"],
    stepExporting: ["Exporting {list}", "ייצוא {list}"],
    thumbnailWord: ["thumbnail", "תמונה ממוזערת"],
    stepSize: ["Reading its size", "קריאת המידות"],
    stepShape: ["Reading its shape", "קריאת הצורה"],
    stepWaiting: ["Waiting for the items inside it", "המתנה לפריטים שבתוכה"],
    stepReplaceAssembly: ["Replacing the saved assembly", "החלפת ההרכבה השמורה"],
    stepSaveAssembly: ["Saving the assembly", "שמירת ההרכבה"],

    // publishTree.ts
    lessThanMinuteLeft: [" - less than a minute left", " - נותרה פחות מדקה"],
    minutesLeft: [" - about {n} min left", ` - נותרו כ-${v("n")} דק׳`],
    writeEditsFailed: ['Writing the edits of "{name}" to Onshape failed: {error}', `כתיבת השינויים של "${v("name")}" ל-Onshape נכשלה: {error}`],
    thumbnailOf: ['Thumbnail of "{name}"', `התמונה הממוזערת של "${v("name")}"`],
    removeStandardFailed: ['Removing the standard-part record of "{name}": {error}', `הסרת רשומת החלק הסטנדרטי של "${v("name")}": {error}`],

    // runPublish.ts
    andMore: [" and {n} more", ` ועוד ${v("n")}`],
    newerMany: [
      "Not published: someone published {names}{more} again after this copy was loaded, so publishing now would overwrite their changes. Nothing was changed. Close this dialog, press Refresh BOM to load the latest, then publish again.",
      "לא פורסם: מישהו פרסם שוב את {names}{more} אחרי שהעותק הזה נטען, ופרסום עכשיו היה דורס את השינויים שלו. שום דבר לא השתנה. סגרו את החלון, לחצו על רענון BOM כדי לטעון את המצב העדכני, ואז פרסמו שוב.",
    ],
    endedStopped: ['Publish BOM of "{name}" stopped', `פרסום ה-BOM של "${v("name")}" נעצר`],
    endedFailed: ['Publish BOM of "{name}" failed', `פרסום ה-BOM של "${v("name")}" נכשל`],
    endedPublished: ['"{name}" was published', `"${v("name")}" פורסמה`],
    itemFailed: ['"{name}" failed while {step}: {error}', `"${v("name")}" נכשל בזמן {step}: {error}`],
    filesDeletedOne: ["{n} uploaded file was deleted", `${v("n")} קובץ שהועלה נמחק`],
    filesDeletedMany: ["{n} uploaded files were deleted", `${v("n")} קבצים שהועלו נמחקו`],
    filesDeletedLater: ["the uploaded files will be deleted later", "הקבצים שהועלו יימחקו מאוחר יותר"],
    stoppedNothingSaved: ["Publish stopped: nothing was saved; {deleted}.", "הפרסום נעצר: שום דבר לא נשמר; {deleted}."],
    blockedInside: ['"{name}" not saved: "{inner}" inside it wasn\'t saved', `"${v("name")}" לא נשמר: "${v("inner")}" שבתוכו לא נשמר`],
    rootNotSavedOne: [
      '"{name}" was not saved, because {n} item in it could not be saved. First: {first}',
      `"${v("name")}" לא נשמרה, כי ${v("n")} פריט בתוכה לא נשמר. הראשון: {first}`,
    ],
    rootNotSavedMany: [
      '"{name}" was not saved, because {n} items in it could not be saved. First: {first}',
      `"${v("name")}" לא נשמרה, כי ${v("n")} פריטים בתוכה לא נשמרו. הראשון: {first}`,
    ],
    otherProblemOne: [" {n} other problem (see the console).", ` עוד ${v("n")} בעיה (ראו ב-console).`],
    otherProblemsMany: [" {n} other problems (see the console).", ` עוד ${v("n")} בעיות (ראו ב-console).`],
    savedItemsKept: [" The items that were saved are kept.", " הפריטים שנשמרו נשארים שמורים."],
    publishedToDb: ['"{name}" was published to the database.', `"${v("name")}" פורסמה למסד הנתונים.`],
    notFullySavedOne: [
      "{n} item could not be fully saved (first: {first}). Publish BOM again to retry.",
      `${v("n")} פריט לא נשמר במלואו (הראשון: {first}). פרסמו את ה-BOM שוב כדי לנסות שוב.`,
    ],
    notFullySavedMany: [
      "{n} items could not be fully saved (first: {first}). Publish BOM again to retry.",
      `${v("n")} פריטים לא נשמרו במלואם (הראשון: {first}). פרסמו את ה-BOM שוב כדי לנסות שוב.`,
    ],
    seePanelOne: ["{n} item could not be fully saved; see the panel.", `${v("n")} פריט לא נשמר במלואו; פרטים בחלונית.`],
    seePanelMany: ["{n} items could not be fully saved; see the panel.", `${v("n")} פריטים לא נשמרו במלואם; פרטים בחלונית.`],
    allSaved: ["Everything was saved to the database.", "הכול נשמר במסד הנתונים."],
    publishFailed: ["Publish failed: {error}", "הפרסום נכשל: {error}"],
    publishFailedWhile: ["Publish failed while {step}: {error}", "הפרסום נכשל בזמן {step}: {error}"],

    // publishSummary.ts
    revisionLabel: ["Revision", "רוויזיה"],
    checkCopies: [
      "{number}: the {n} parts named {names} will be combined into one part.",
      `${v("number")}: ${v("n")} החלקים בשם {names} יאוחדו לחלק אחד.`,
    ],
    checkCombinable: [
      '{number} is used by {names}, with different names. Unless you fix it in Onshape first, they will be combined into one part named "{kept}".',
      `המק״ט ${v("number")} משמש את {names}, עם שמות שונים. אם לא תתקנו את זה קודם ב-Onshape, הם יאוחדו לחלק אחד בשם "${v("kept")}".`,
    ],
    checkWithAssembly: [
      "{number} is used by {names}, including an assembly. Fix it in Onshape; they will be published as they are.",
      `המק״ט ${v("number")} משמש את {names}, כולל הרכבה. תקנו את זה ב-Onshape; הם יפורסמו כמו שהם.`,
    ],
    checkFailed: [
      "Couldn't check the database for catalog numbers already in use; publishing without that check.",
      "לא ניתן היה לבדוק במסד הנתונים אילו מק״טים כבר בשימוש; הפרסום ימשיך בלי הבדיקה הזו.",
    ],
    checkUsedOutside: [
      "{number} is already used in the database by {names}, outside this assembly.",
      `המק״ט ${v("number")} כבר בשימוש במסד הנתונים על ידי {names}, מחוץ להרכבה הזו.`,
    ],
  },
  "publish"
);
