import { defineStrings } from "../../i18n/language";

/** Loading a BOM's tree (bomTree.ts): its errors. (Not imported by the server.) */
export const strings = defineStrings(
  {
    containsItself: "\"{name}\" is inside itself ({path}). Fix the assembly in Onshape, then publish it again.",
    subNotSaved: "A sub-assembly of \"{parent}\" hasn't been published yet. Open \"{parent}\" in the extension and publish it, then try again.",
    notSaved: "This assembly hasn't been published yet. Open it in the extension and publish it, then try again.",
  },
  {
    containsItself: "\"{name}\" נמצאת בתוך עצמה ({path}). תקנו את ההרכבה ב־Onshape ופרסמו אותה שוב.",
    subNotSaved: "תת־הרכבה של \"{parent}\" עדיין לא פורסמה. פתחו את \"{parent}\" בתוסף ופרסמו אותה, ואז נסו שוב.",
    notSaved: "ההרכבה הזו עדיין לא פורסמה. פתחו אותה בתוסף ופרסמו אותה, ואז נסו שוב.",
  }
);
