import { defineStrings } from "../../../../shared/i18n/language";

/**
 * The Data health page (for every signed-in member, so translated). The
 * problems' titles and messages come from the server and stay English.
 */
export const strings = defineStrings(
  {
    title: "Data health",
    intro: "Problems in the saved parts and assemblies. Errors are data the app should never have saved; warnings are data the team should fix.",
    lastChecked: " Last checked {time}.",
    filter: "Filter by name, Catalog No., assembly…",
    checking: "Checking...",
    refresh: "Refresh",
    loadError: "Couldn't check the data",
    checkingDatabase: "Checking the database…",
    noProblems: "No problems found.",
    problemTypes: "Problem types",
    error: "Error",
    warning: "Warning",
    errorTag: "error",
    warningTag: "warning",
    nothingMatches: "Nothing matches the filter.",
    notInAnyAssembly: "These parts aren't in any assembly. Talk to Eyal for further questions.",
    usedIn: "in:",
    subAssembly: "Sub-assembly",
    part: "Part",
    notSaved: "(not saved)",
  },
  {
    title: "תקינות הנתונים",
    intro: "בעיות בחלקים ובמכלולים השמורים. שגיאות הן נתונים שהאפליקציה לא הייתה אמורה לשמור בכלל; אזהרות הן נתונים שהקבוצה צריכה לתקן.",
    lastChecked: " נבדק לאחרונה ב־{time}.",
    filter: "סינון לפי שם, מק״ט, מכלול…",
    checking: "בודק...",
    refresh: "רענון",
    loadError: "לא הצלחנו לבדוק את הנתונים",
    checkingDatabase: "בודקים את מסד הנתונים…",
    noProblems: "לא נמצאו בעיות.",
    problemTypes: "סוגי בעיות",
    error: "שגיאה",
    warning: "אזהרה",
    errorTag: "שגיאה",
    warningTag: "אזהרה",
    nothingMatches: "אין תוצאות שמתאימות לסינון.",
    notInAnyAssembly: "החלקים האלה לא נמצאים באף מכלול. לשאלות נוספות דברו עם אייל.",
    usedIn: "בשימוש ב:",
    subAssembly: "תת-מכלול",
    part: "חלק",
    notSaved: "(לא שמור)",
  }
);
