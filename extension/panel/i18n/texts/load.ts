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
  },
  "load"
);
