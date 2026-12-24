/**
 * Mass is kept in kilograms (as the database stores it) and shown in grams,
 * like the website (the user's report, 2026-12-24: "should be g").
 */

/** Grams for display: one decimal under 10 g (4.2), whole grams above (78, 1250). 0 / none = 0. */
export function kgToGrams(kg: number | null | undefined): number {
  if (!kg || !Number.isFinite(kg)) return 0;
  const g = kg * 1000;
  return Math.abs(g) < 10 ? Math.round(g * 10) / 10 : Math.round(g);
}

/** A BOM table Mass cell (the column's title says grams): "4.2", "1,250"; "" when not set. */
export function gramsCell(kg: number | string | null | undefined): string {
  const g = kgToGrams(Number(kg));
  return g ? g.toLocaleString("en-US") : "";
}
