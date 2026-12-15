import { defineStrings } from "../../i18n/language";

/** Loading a BOM's tree (bomTree.ts): its errors. (Not imported by the server.) */
export const strings = defineStrings(
  {
    containsItself: "\"{name}\" is inside itself ({path}). Fix the assembly in Onshape, then publish it again.",
    subNotSaved: "A sub-assembly of \"{parent}\" hasn't been published yet. Open \"{parent}\" in the extension and publish it, then try again.",
    notSaved: "This assembly hasn't been published yet. Open it in the extension and publish it, then try again.",
  },
  {
    containsItself: "\"{name}\" נמצא בתוך עצמו ({path}). תקנו את המכלול ב־Onshape ופרסמו אותו שוב.",
    subNotSaved: "תת-מכלול של \"{parent}\" עדיין לא פורסם. פתחו את \"{parent}\" בתוסף ופרסמו אותו, ואז נסו שוב.",
    notSaved: "המכלול הזה עדיין לא פורסם. פתחו אותו בתוסף ופרסמו אותו, ואז נסו שוב.",
  }
);
