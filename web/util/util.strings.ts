import { defineStrings } from "../../shared/i18n/language";

/**
 * The website's helpers: copying, the parts PDF, names and labels, and the
 * work-order deletion texts. (The admin's Deleted-tab line stays English.)
 */
export const strings = defineStrings(
  {
    copied: "Copied {what}: {text}",
    copyFailed: "Couldn't copy the {what}. Select it and press Ctrl+C.",
    partFallback: "Part {id}",
    revTag: "Rev {revision}",
    extensionLabel: "extension {version}",
    // The parts PDF
    pdfImage: "Image",
    pdfDone: "Done",
    // Work-order deletion
    bannerPending: "This work order is waiting for the admin to approve its deletion.",
    bannerDeletedUntil: "This work order was deleted. The admin can bring it back until {date}.",
    bannerDeleted: "This work order was deleted.",
    deleteQuestion: "Delete “{name}”?",
    memberBody: "It will be hidden right away, and the admin will be asked to approve the deletion. Until then, the admin can bring it back.",
    memberDone: "Sent to the admin for deletion. The work order is hidden now. Ask the admin if you need it back.",
    adminBody: "It will be hidden right away. You can bring it back from Deletes for 30 days.",
    adminDone: "Work order deleted. You can restore it from Deletes for 30 days.",
    saveRefusedDeleted: "This work order was deleted, so your change wasn't saved. Ask the admin if you need it back.",
    acceptedUntil: "“{name}” deleted. It can be restored until {date}.",
    accepted: "“{name}” deleted.",
    denied: "Deletion denied: “{name}” is back in Work Orders.",
    restored: "“{name}” restored: it's back in Work Orders.",
  },
  {
    copied: "הועתק {what}: \u2068{text}\u2069",
    copyFailed: "לא הצלחנו להעתיק את ה{what}. סמנו אותו ולחצו Ctrl+C.",
    partFallback: "חלק \u2068{id}\u2069",
    revTag: "מהדורה {revision}",
    extensionLabel: "תוסף {version}",
    pdfImage: "תמונה",
    pdfDone: "בוצע",
    bannerPending: "פקודת העבודה הזו מחכה שהמנהל יאשר את המחיקה שלה.",
    bannerDeletedUntil: "פקודת העבודה הזו נמחקה. המנהל יכול להחזיר אותה עד {date}.",
    bannerDeleted: "פקודת העבודה הזו נמחקה.",
    deleteQuestion: "למחוק את \"\u2068{name}\u2069\"?",
    memberBody: "היא תוסתר מיד, והמנהל יתבקש לאשר את המחיקה. עד אז המנהל יכול להחזיר אותה.",
    memberDone: "נשלח למנהל למחיקה. פקודת העבודה מוסתרת עכשיו. אם צריך אותה בחזרה, בקשו מהמנהל.",
    adminBody: "היא תוסתר מיד. אפשר להחזיר אותה מ־Deletes במשך 30 יום.",
    adminDone: "פקודת העבודה נמחקה. אפשר לשחזר אותה מ־Deletes במשך 30 יום.",
    saveRefusedDeleted: "פקודת העבודה הזו נמחקה, אז השינוי שלכם לא נשמר. אם צריך אותה בחזרה, בקשו מהמנהל.",
    acceptedUntil: "\"\u2068{name}\u2069\" נמחקה. אפשר לשחזר אותה עד {date}.",
    accepted: "\"\u2068{name}\u2069\" נמחקה.",
    denied: "המחיקה נדחתה: \"\u2068{name}\u2069\" חזרה לפקודות העבודה.",
    restored: "\"\u2068{name}\u2069\" שוחזרה: היא חזרה לפקודות העבודה.",
  }
);
