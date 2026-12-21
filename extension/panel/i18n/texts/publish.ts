/** Publishing: its steps, results and errors (bom/publish/). */
import { texts } from "../texts";

/** A placeholder kept left to right inside Hebrew (a name, number or value). */
const v = (name: string) => `⁨{${name}}⁩`;

export const tPublish = texts(
  {
    // publishErrors.ts
    retry: ["Press Publish BOM again to retry.", "לחצו שוב על פרסום בום כדי לנסות שוב."],
    retryPart: ["Publish it again to retry.", "פרסמו אותו שוב כדי לנסות שוב."],
    onshapeRateLimited: ["Onshape is limiting how many requests we send.", "Onshape מגביל את מספר הבקשות שאנחנו שולחים."],
    waitThen: ["Wait a minute, then {retry}", "חכו דקה, ואז {retry}"],
    onshapeUnreachable: ["Onshape could not be reached.", "לא ניתן היה להתחבר ל-Onshape."],
    checkConnectionThen: ["Check your internet connection, then {retry}", "בדקו את החיבור לאינטרנט, ואז {retry}"],
    onshapeRefused: ["Onshape didn't allow this: you may not have permission to edit this document.", "Onshape לא איפשר את זה: ייתכן שאין לכם הרשאה לערוך את המסמך."],
    onshapeRefusedNext: [
      "Make sure you are signed in to Onshape in this browser and can edit this document, then publish again.",
      "ודאו שאתם מחוברים ל-Onshape בדפדפן הזה ושיש לכם הרשאה לערוך את המסמך, ואז פרסמו שוב.",
    ],
    onshapeNotFound: [
      "Onshape could not find an item: it may have been deleted, moved or changed since the BOM was loaded.",
      "Onshape לא מצא מרכיב: ייתכן שהוא נמחק, הועבר או השתנה מאז שהבום נטען.",
    ],
    refreshBomThen: ["Press Refresh BOM, then publish again.", "לחצו על רענון בום, ואז פרסמו שוב."],
    refreshThen: ["Press Refresh, then publish again.", "לחצו על רענון, ואז פרסמו שוב."],
    // The server refuses a Part type change (#44) from a session that isn't signed in, or a value it doesn't know.
    partTypeNeedsSignIn: ["Changing a Part type needs a signed-in user.", "שינוי של סוג מרכיב דורש משתמש מחובר."],
    partTypeNeedsSignInNext: ["Sign in with Google in the panel, then publish again.", "התחברו עם Google בפאנל, ואז פרסמו שוב."],
    badPartType: ["The server didn't accept this Part type.", "השרת לא קיבל את סוג המרכיב הזה."],
    savedSameMoment: ["Someone else saved the same item at the same moment.", "מישהו אחר שמר את אותו מרכיב באותו רגע."],
    serverNotFound: ["Something this BOM uses was deleted or changed since it was loaded.", "משהו שהבום הזה משתמש בו נמחק או השתנה מאז שהוא נטען."],
    serverUnreachable: [
      "The BOM server could not be reached (you may be offline, or it may be starting up).",
      "לא ניתן היה להתחבר לשרת הבום (ייתכן שאין חיבור לאינטרנט, או שהשרת עולה כרגע).",
    ],
    checkConnectionWaitThen: ["Check your internet connection, wait a few seconds, then {retry}", "בדקו את החיבור לאינטרנט, חכו כמה שניות, ואז {retry}"],

    // Buttons named in messages
    refreshBomButton: ["Refresh BOM", "רענון בום"],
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
    stepSaveDb: ["Saving its data", "שמירת הנתונים שלו"],
    stepSaveStandard: ["Saving as a bought item", "שמירה כפריט קנוי"],
    stepRemoveStandard: ["Removing it from the bought items", "הסרתו מהפריטים הקנויים"],
    stepExporting: ["Exporting {list}", "ייצוא {list}"],
    thumbnailWord: ["thumbnail", "תמונה ממוזערת"],
    stepSize: ["Reading its size", "קריאת המידות"],
    stepShape: ["Reading its shape", "קריאת הצורה"],
    stepWaiting: ["Waiting for the items inside it", "המתנה למרכיבים שבתוכו"],
    stepReplaceAssembly: ["Replacing the saved assembly", "החלפת המכלול השמור"],
    stepSaveAssembly: ["Saving the assembly", "שמירת המכלול"],

    // publishTree.ts
    lessThanMinuteLeft: [" - less than a minute left", " - נותרה פחות מדקה"],
    minutesLeft: [" - about {n} min left", ` - נותרו כ-${v("n")} דק׳`],
    writeEditsFailed: ['Writing the edits of "{name}" to Onshape failed: {error}', `כתיבת השינויים של "${v("name")}" ל-Onshape נכשלה: {error}`],
    thumbnailOf: ['Thumbnail of "{name}"', `התמונה הממוזערת של "${v("name")}"`],
    removeStandardFailed: ['Couldn\'t remove "{name}" from the bought items: {error}', `לא ניתן היה להסיר את "${v("name")}" מהפריטים הקנויים: {error}`],

    // runPublish.ts
    andMore: [" and {n} more", ` ועוד ${v("n")}`],
    newerMany: [
      "Not published: someone published {names}{more} again after this copy was loaded, so publishing now would overwrite their changes. Nothing was changed. Close this dialog, press Refresh BOM to load the latest, then publish again.",
      "לא פורסם: מישהו פרסם שוב את {names}{more} אחרי שהעותק הזה נטען, ופרסום עכשיו היה דורס את השינויים שלו. שום דבר לא השתנה. סגרו את החלון, לחצו על רענון בום כדי לטעון את המצב העדכני, ואז פרסמו שוב.",
    ],
    endedStopped: ['Publish BOM of "{name}" stopped', `פרסום הבום של "${v("name")}" נעצר`],
    endedFailed: ['Publish BOM of "{name}" failed', `פרסום הבום של "${v("name")}" נכשל`],
    endedPublished: ['"{name}" was published', `"${v("name")}" פורסם`],
    itemFailed: ['"{name}" failed while {step}: {error}', `"${v("name")}" נכשל בזמן {step}: {error}`],
    filesDeletedOne: ["{n} uploaded file was deleted", `${v("n")} קובץ שהועלה נמחק`],
    filesDeletedMany: ["{n} uploaded files were deleted", `${v("n")} קבצים שהועלו נמחקו`],
    filesDeletedLater: ["the uploaded files will be deleted later", "הקבצים שהועלו יימחקו מאוחר יותר"],
    stoppedNothingSaved: ["Publish stopped: nothing was saved; {deleted}.", "הפרסום נעצר: שום דבר לא נשמר; {deleted}."],
    blockedInside: ['"{name}" not saved: "{inner}" inside it wasn\'t saved', `"${v("name")}" לא נשמר: "${v("inner")}" שבתוכו לא נשמר`],
    rootNotSavedOne: [
      '"{name}" was not saved, because {n} item in it could not be saved. First: {first}',
      `"${v("name")}" לא נשמר, כי ${v("n")} מרכיב בתוכו לא נשמר. הראשון: {first}`,
    ],
    rootNotSavedMany: [
      '"{name}" was not saved, because {n} items in it could not be saved. First: {first}',
      `"${v("name")}" לא נשמר, כי ${v("n")} מרכיבים בתוכו לא נשמרו. הראשון: {first}`,
    ],
    otherProblemOne: [" {n} other problem (see the console).", ` עוד ${v("n")} בעיה (נמצאת בקונסול).`],
    otherProblemsMany: [" {n} other problems (see the console).", ` עוד ${v("n")} בעיות (נמצאות בקונסול).`],
    savedItemsKept: [" The items that were saved are kept.", " המרכיבים שנשמרו נשארים שמורים."],
    publishedToDb: ['"{name}" was published.', `"${v("name")}" פורסם.`],
    notFullySavedOne: [
      "{n} item could not be fully saved (first: {first}). Publish BOM again to retry.",
      `${v("n")} מרכיב לא נשמר במלואו (הראשון: {first}). פרסמו את הבום שוב כדי לנסות שוב.`,
    ],
    notFullySavedMany: [
      "{n} items could not be fully saved (first: {first}). Publish BOM again to retry.",
      `${v("n")} מרכיבים לא נשמרו במלואם (הראשון: {first}). פרסמו את הבום שוב כדי לנסות שוב.`,
    ],
    seePanelOne: ["{n} item could not be fully saved; see the panel.", `${v("n")} מרכיב לא נשמר במלואו; פרטים בחלונית.`],
    seePanelMany: ["{n} items could not be fully saved; see the panel.", `${v("n")} מרכיבים לא נשמרו במלואם; פרטים בחלונית.`],
    allSaved: ["Everything was published.", "הכול פורסם."],
    publishFailed: ["Publish failed: {error}", "הפרסום נכשל: {error}"],
    publishFailedWhile: ["Publish failed while {step}: {error}", "הפרסום נכשל בזמן {step}: {error}"],

    // publishSummary.ts
    revisionLabel: ["Revision", "מהדורה"],
    checkCopies: [
      "{number}: the {n} parts named {names} will be combined into one part.",
      `${v("number")}: ${v("n")} החלקים בשם {names} יאוחדו לחלק אחד.`,
    ],
    checkCombinable: [
      'The catalog number {number} is used by {items}, which have different names. Unless you fix it in Onshape first, they will be combined into one part named "{kept}".',
      `המק״ט ${v("number")} משמש {items}, עם שמות שונים. אם לא תתקנו את זה קודם ב-Onshape, הם יאוחדו לחלק אחד בשם "${v("kept")}".`,
    ],
    checkWithAssembly: [
      "The catalog number {number} is used by {items}. Give each its own catalog number in Onshape; until then they will be published as they are.",
      `המק״ט ${v("number")} משמש {items}. תנו לכל אחד מק״ט משלו ב-Onshape; עד אז הם יפורסמו כמו שהם.`,
    ],
    checkFailed: [
      "Couldn't check which catalog numbers are already taken. You can still publish, without that check.",
      "לא ניתן היה לבדוק אילו מק״טים כבר תפוסים. אפשר לפרסם גם בלי הבדיקה הזו.",
    ],
    checkUsedOutside: [
      "The catalog number {number} is also used by {items}, outside this assembly. If that's a mistake, give this one its own number in Onshape.",
      `המק״ט ${v("number")} משמש גם {items}, מחוץ למכלול הזה. אם זו טעות, תנו לזה מק״ט משלו ב-Onshape.`,
    ],
  },
  "publish"
);
