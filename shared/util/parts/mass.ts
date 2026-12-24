/**
 * Mass is stored in kilograms (Onshape's mass, as the extension saves it: an
 * M5 screw is 0.004) and shown in grams, on the website and in the extension
 * panel alike. It comes only from Onshape: the website never edits it
 * (web/util/partEditFields.ts). No React here: the server may bundle it too.
 */

/** Grams for display: one decimal under 10 g (4.2), whole grams above (78, 1250). 0 / none = 0. */
export function kgToGrams(kg: number | null | undefined): number {
  if (!kg || !Number.isFinite(kg)) return 0;
  const g = kg * 1000;
  return Math.abs(g) < 10 ? Math.round(g * 10) / 10 : Math.round(g);
}

/** "4 g", "4.2 g", "1,250 g"; "" when not set. */
export function formatGrams(kg: number | null | undefined): string {
  const g = kgToGrams(kg);
  return g ? `${g.toLocaleString("en-US")} g` : "";
}
