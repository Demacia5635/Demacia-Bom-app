import { defineStrings } from "../../../../shared/i18n/language";

/** The "What's new" pages' own texts (the update notes themselves stay English). */
export const strings = defineStrings(
  {
    title: "What's new",
    extensionTitle: "What's new in the extension",
    website: "Website",
    extension: "Extension",
    whoseNotes: "Whose notes",
    websiteVersion: "Website v{version}",
    extensionVersion: "Extension v{version}",
    websiteIntro: "What each version of the website changed, newest first.",
    extensionIntro: "What each version of the extension changed, newest first.",
    version: "Version {version}",
    latest: "Latest",
    nextVersion: "Next version (not released yet)",
    nextVersionPlanned: "Next version ({planned}, not released yet)",
  },
  {
    title: "מה חדש",
    extensionTitle: "מה חדש בתוסף",
    website: "אתר",
    extension: "תוסף",
    whoseNotes: "של מי העדכונים",
    websiteVersion: "אתר v{version}",
    extensionVersion: "תוסף v{version}",
    websiteIntro: "מה השתנה בכל גרסה של האתר, מהחדשה לישנה.",
    extensionIntro: "מה השתנה בכל גרסה של התוסף, מהחדשה לישנה.",
    version: "גרסה {version}",
    latest: "האחרונה",
    nextVersion: "הגרסה הבאה (עוד לא יצאה)",
    nextVersionPlanned: "הגרסה הבאה ({planned}, עוד לא יצאה)",
  }
);
