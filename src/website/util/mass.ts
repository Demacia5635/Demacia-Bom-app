/**
 * Mass is stored in kilograms (Onshape's BOM "Mass", as the extension saves
 * it: an M5 screw is 0.004) and shown in grams on the website. Edits made in
 * grams are saved back in kilograms, so the stored data and the extension
 * don't change.
 */

/** Grams for display and editing: one decimal under 10 g (4.2), whole grams above (78, 1250). 0 / none = 0. */
export function kgToGrams(kg: number | null | undefined): number {
  if (!kg || !Number.isFinite(kg)) return 0;
  const g = kg * 1000;
  return Math.abs(g) < 10 ? Math.round(g * 10) / 10 : Math.round(g);
}

/** Kilograms to store, from grams typed on the website. */
export function gramsToKg(g: number | null | undefined): number {
  if (!g || !Number.isFinite(g)) return 0;
  // Rounded to the microgram, so 12.5 g is 0.0125 kg (not 0.012499999…).
  return Math.round(g * 1000) / 1_000_000;
}

/** "4 g", "4.2 g", "1,250 g"; "" when not set. */
export function formatGrams(kg: number | null | undefined): string {
  const g = kgToGrams(kg);
  return g ? `${g.toLocaleString("en-US")} g` : "";
}
