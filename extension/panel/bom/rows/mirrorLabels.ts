/**
 * How the mirrored-copy question and its answers list name an item (the
 * user's format, 2026-12-13): its catalog number, then its name in
 * parentheses ("2710-3015 (Part 1)"), or just its quoted name without a
 * number. When the two sides' names are the same or close, each also says
 * where it is ("[row 26, in "Drum"]"), so the user can tell them apart.
 */
import type AssemblyBomRow from "../models/assemblyBomRow";
import { isRtl } from "../../i18n/language";
import { tBomUi as t } from "../../i18n/texts/bomComponents";
import { tRows } from "../../i18n/texts/rows";
import { quoted } from "./sameParts";
import type { MirrorCandidate } from "./mirrorCopies";

/** An item's name and catalog number ("" for none), as it was asked. */
export interface MirrorItemName {
  name: string;
  number: string;
}

export const mirrorItemName = (row: AssemblyBomRow): MirrorItemName => ({
  name: String(row.name ?? "").trim(),
  number: String(row.catalogNumber ?? "").trim(),
});

const iso = (text: string) => (isRtl() ? `⁨${text}⁩` : text);

/** "2710-3015 (Part 1)", or "\"Part 1\"" without a catalog number. */
export const mirrorItemText = (item: MirrorItemName): string =>
  item.number ? t("mirrorItem", { number: iso(item.number), name: iso(item.name) }) : quoted(item.name);

/** "A", "A and B", "A, B and C" (each text once). */
export function mirrorListText(texts: string[]): string {
  const list = [...new Set(texts)];
  return list.length <= 1 ? list.join("") : tRows("listAnd", { list: list.slice(0, -1).join(", "), last: list[list.length - 1] });
}

/** Letters and digits only, case ignored: "Part 1", "part-1" and "PART_1" are close. */
const loose = (name: string) => name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");

/** The two names are the same or close (so the question says where each one is). */
export const namesClash = (a: string, b: string): boolean => loose(a) !== "" && loose(a) === loose(b);

/** Where a row is: its row number in the table (when shown there) and the assembly it's in. */
export interface MirrorPlace {
  row?: number;
  parent: string;
}

/** "[row 26, in "Drum"]" (without the row when it isn't shown in the table). */
export const mirrorPlaceText = (place: MirrorPlace): string =>
  t("mirrorPlace", {
    place: [place.row ? t("mirrorPlaceRow", { n: place.row }) : "", t("mirrorPlaceIn", { parent: quoted(place.parent) })].filter(Boolean).join(", "),
  });

/**
 * The texts of a question's two sides: the mirrored rows (a kit: its parts,
 * each once) and the original. `placeOf` adds where each side is when the
 * names are the same or close.
 */
export function mirrorQuestionTexts(
  question: MirrorCandidate,
  placeOf?: (row: AssemblyBomRow) => MirrorPlace
): { mirrored: string[]; original: string } {
  const first = question.mirrored[0];
  const originalName = String(question.original.name ?? "").trim();
  const clash = question.mirrored.some((r) => namesClash(String(r.name ?? "").trim(), originalName));
  const withPlace = (row: AssemblyBomRow) =>
    clash && placeOf ? `${mirrorItemText(mirrorItemName(row))} ${mirrorPlaceText(placeOf(row))}` : mirrorItemText(mirrorItemName(row));
  // A kit's parts: each item once (by its text), in order; a part: its first use.
  const mirrored = question.kind === "kit" ? [...new Set(question.mirrored.map(withPlace))] : first ? [withPlace(first)] : [];
  return { mirrored, original: withPlace(question.original) };
}
