import { defineStrings } from "../../i18n/language";

/** Loading a BOM's tree (bomTree.ts): its errors. (Not imported by the server.) */
export const strings = defineStrings(
  {
    containsItself: "Assembly {id} contains itself (via {path}). Fix the BOM and publish it again.",
    notSaved: "Assembly {id} isn't saved in the database. Publish the BOM again.",
  },
  {
    containsItself: "ההרכבה \u2068{id}\u2069 מכילה את עצמה (דרך \u2068{path}\u2069). תקנו את ה-BOM ופרסמו אותו שוב.",
    notSaved: "ההרכבה \u2068{id}\u2069 לא שמורה במסד הנתונים. פרסמו את ה-BOM שוב.",
  }
);
