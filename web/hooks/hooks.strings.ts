import { defineStrings } from "../../shared/i18n/language";

/** The website's shared hooks: the leave-page question, opening a part from the address. */
export const strings = defineStrings(
  {
    leaveUnsaved: "Some edits aren't saved yet. Leave this page anyway?",
    partNotSaved: "That part isn't saved in the database (yet).",
    couldNotOpenPart: "Couldn't open the part",
  },
  {
    leaveUnsaved: "חלק מהשינויים עוד לא נשמרו. לעזוב את הדף בכל זאת?",
    partNotSaved: "החלק הזה (עדיין) לא שמור במסד הנתונים.",
    couldNotOpenPart: "לא הצלחנו לפתוח את החלק",
  }
);
