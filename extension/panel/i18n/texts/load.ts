/** How long ago the tree was read (bom/load/). */
import { texts } from "../texts";

/** A placeholder kept left to right inside Hebrew (a number). */
const v = (name: string) => `⁨{${name}}⁩`;

export const tLoad = texts(
  {
    justNow: ["just now", "הרגע"],
    minutesAgo: ["{n} min ago", `לפני ${v("n")} דק׳`],
    hoursAgo: ["{n} h ago", `לפני ${v("n")} שע׳`],
    dayAgo: ["{n} day ago", `לפני ${v("n")} יום`],
    daysAgo: ["{n} days ago", `לפני ${v("n")} ימים`],
    // loadTree.ts: the top assembly's published data couldn't be loaded.
    lookupProblemTop: [
      "⚠ Couldn't load what was published for this assembly, so it's shown from Onshape only. Press Refresh BOM; if this stays, publishing may fail. {problem}",
      "⚠ לא ניתן היה לטעון את מה שפורסם להרכבה הזו, ולכן היא מוצגת מ-Onshape בלבד. לחצו על רענון בום; אם זה נשאר, הפרסום עלול להיכשל. {problem}",
    ],
  },
  "load"
);
