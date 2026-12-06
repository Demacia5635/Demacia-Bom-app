/**
 * The panel's frame: the tab and start screens, sign-in, the server banner,
 * the usage-statistics prompt, the update bar and Onshape's errors.
 * Names in Hebrew texts sit in U+2068…U+2069 so they keep their own direction.
 */
import { texts } from "../texts";

export const tApp = texts(
  {
    // PanelApp / tabType
    readingTab: ["Reading this tab...", "קוראים את הלשונית..."],
    openAssembly: ["Open an Onshape assembly in this tab to see its bill of materials.", "פתחו הרכבה של Onshape בלשונית הזו כדי לראות את רשימת החלקים שלה."],
    tabPartStudio: [
      "This is a Part Studio. Demacia BOM works with assemblies: open an assembly tab to see its bill of materials.",
      "זהו Part Studio. ‏Demacia BOM עובד עם הרכבות: פתחו לשונית של הרכבה כדי לראות את רשימת החלקים שלה.",
    ],
    tabOther: ["This tab isn't an assembly. Open an assembly tab to see its bill of materials.", "הלשונית הזו אינה הרכבה. פתחו לשונית של הרכבה כדי לראות את רשימת החלקים שלה."],
    // HostedPanel
    starting: ["Starting…", "מתחילים…"],
    openFromExtension: ["Open this from the Demacia BOM extension.", "פתחו את זה מהתוסף Demacia BOM."],
    updateNeeded: [
      "Please update the extension. This version of the panel needs a newer Demacia BOM extension. Download it from the team's Drive folder:",
      "יש לעדכן את התוסף. הגרסה הזו של הפאנל צריכה גרסה חדשה יותר של התוסף Demacia BOM. הורידו אותה מתיקיית ה-Drive של הקבוצה:",
    ],
    openFolder: ["Open the folder", "פתיחת התיקייה"],
    noAnswer: ["The extension didn't answer.", "התוסף לא ענה."],
    retry: ["Retry", "ניסיון חוזר"],
    // panelUpdate / PanelUpdateBar
    newVersion: ["A new version of the panel is ready.", "גרסה חדשה של הפאנל מוכנה."],
    reload: ["Reload", "טעינה מחדש"],
    versionPanel: ["Panel {v}", "פאנל ⁨{v}⁩"],
    versionExtension: ["extension {v}", "תוסף ⁨{v}⁩"],
    // GoogleSignInGate
    checkingSignIn: ["Checking your sign-in…", "בודקים את ההתחברות…"],
    googleIntro: [
      "Sign in with your Google account to use the extension. Only Demacia 5635 team members can use it.",
      "התחברו עם חשבון Google כדי להשתמש בתוסף. רק חברי קבוצת Demacia 5635 יכולים להשתמש בו.",
    ],
    signInFailed: ["Sign-in didn't finish.", "ההתחברות לא הושלמה."],
    notOnTeam: ["This Google account isn't on the team list. Ask {admin} to add it.", "חשבון ה-Google הזה לא נמצא ברשימת הקבוצה. בקשו מ⁨{admin}⁩ להוסיף אותו."],
    signingIn: ["Signing in…", "מתחברים…"],
    tryAgain: ["Try again", "ניסיון נוסף"],
    useAnotherAccount: ["Use another account", "חשבון אחר"],
    signInWithGoogle: ["Sign in with Google", "התחברות עם Google"],
    // OnshapeSignInCheck
    notMemberTitle: ["This extension is for Demacia 5635's Onshape team.", "התוסף הזה מיועד לצוות ה-Onshape של Demacia 5635."],
    notMemberNamed: [
      "You're signed in to Onshape as {name}, who isn't in the team. Ask {admin} for access.",
      "המשתמש שמחובר ל-Onshape, ⁨{name}⁩, אינו בצוות. בקשו גישה מ⁨{admin}⁩.",
    ],
    notMember: ["You're signed in to Onshape, who isn't in the team. Ask {admin} for access.", "המשתמש שמחובר ל-Onshape אינו בצוות. בקשו גישה מ⁨{admin}⁩."],
    teamCheckFailed: ["Couldn't check your Onshape team.", "לא הצלחנו לבדוק את צוות ה-Onshape שלך."],
    checkAgain: ["Check again", "בדיקה חוזרת"],
    notSignedIn: ["You're not signed in to Onshape.", "לא התחברת ל-Onshape."],
    signInThenRetry: ["Sign in to Onshape in this browser, then try again.", "התחברו ל-Onshape בדפדפן הזה ונסו שוב."],
    checkingOnshape: ["Checking your Onshape sign-in and team...", "בודקים את ההתחברות ל-Onshape ואת הצוות..."],
    // TelemetryConsentPrompt
    statsLabel: ["Usage statistics", "נתוני שימוש"],
    statsAsk: [
      "Share anonymous-ish usage statistics with the team's server? Includes your Onshape name, the operations and their timings.",
      "לשתף נתוני שימוש (כמעט אנונימיים) עם השרת של הקבוצה? כולל את השם שלך ב-Onshape, הפעולות ומשכי הזמן שלהן.",
    ],
    allow: ["Allow", "אישור"],
    noThanks: ["No thanks", "לא, תודה"],
    // PanelServerBanner
    serverUpdating: ["The server is being updated", "השרת מתעדכן"],
    serverWaking: ["Waking up the server", "מעירים את השרת"],
    serverDatabase: ["The database is reconnecting", "מסד הנתונים מתחבר מחדש"],
    serverWakingTime: [" (about 30–60 seconds)", " (בערך 30–60 שניות)"],
    serverDontChange: [
      "Please don't make changes or publish until it's back; they may not be saved.",
      "נא לא לבצע שינויים או לפרסם עד שהשרת יחזור; ייתכן שהם לא יישמרו.",
    ],
    serverChecking: ["Checking again every few seconds… Publish BOM is off until then.", "בודקים שוב כל כמה שניות… פרסום BOM כבוי עד אז."],
    serverTakingLong: [
      "Taking longer than usual. If it doesn't come back in a few minutes, tell {admin}.",
      "זה לוקח יותר זמן מהרגיל. אם השרת לא חוזר בתוך כמה דקות, ספרו ל⁨{admin}⁩.",
    ],
    // panelError (Onshape) / PanelErrorBoundary
    onshapeOffline: ["Onshape could not be reached. Check your internet connection, then try again.", "לא הצלחנו להגיע ל-Onshape. בדקו את החיבור לאינטרנט ונסו שוב."],
    onshapeRateLimited: ["Onshape is limiting how many requests we send. Wait a minute, then try again.", "‏Onshape מגביל את מספר הבקשות שאנחנו שולחים. חכו דקה ונסו שוב."],
    onshapeRefused: [
      "Onshape refused the request (no permission). Make sure you're signed in to Onshape in this browser and can open this document.",
      "‏Onshape דחה את הבקשה (אין הרשאה). ודאו שהתחברתם ל-Onshape בדפדפן הזה ושיש לכם גישה למסמך הזה.",
    ],
    onshapeNotFound: [
      "Onshape could not find an item: it may have been deleted, moved or changed since it was loaded. Refresh, then try again.",
      "‏Onshape לא מצא פריט: ייתכן שהוא נמחק, הועבר או השתנה מאז שנטען. רעננו ונסו שוב.",
    ],
    reloadPanel: ["Reload the panel", "טעינת הפאנל מחדש"],
  },
  "app"
);
