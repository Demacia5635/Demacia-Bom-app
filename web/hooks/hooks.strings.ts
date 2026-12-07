import { defineStrings } from "../../shared/i18n/language";

/** The website's shared hooks: the leave-page question, opening a part from the address. */
export const strings = defineStrings(
  {
    leaveUnsaved: "Some edits aren't saved yet. Leave this page anyway?",
    partNotSaved: "This part hasn't been published yet. Publish its BOM from the extension first.",
    couldNotOpenPart: "Couldn't open the part",
  },
  {
    leaveUnsaved: "חלק מהשינויים עוד לא נשמרו. לעזוב את הדף בכל זאת?",
    partNotSaved: "החלק הזה עדיין לא פורסם. פרסמו קודם את הבום שלו מהתוסף.",
    couldNotOpenPart: "לא הצלחנו לפתוח את החלק",
  }
);
