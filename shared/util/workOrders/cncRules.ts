/**
 * The CNC merge rule: which parts of a work order can be cut together in one
 * CNC run. The website checks it before merging (web/pages/workOrder/cnc/cncGroups.ts)
 * and the server checks it again (POST /db/workOrder/id/:id/cncGroup).
 * A part here is its size ("25 × 8 × 6 mm") and material.
 */
interface CncPart {
  size?: string;
  material?: string;
}

/** A part's three sides in mm ("25 × 8 × 6 mm" -> [25, 8, 6]), or null when its size isn't known. */
export function partSides(size: string | undefined): number[] | null {
  const text = (size ?? "").trim();
  if (text && !/mm$/i.test(text)) return null; // only millimetres are compared
  const sides = text.match(/\d+(?:\.\d+)?/g)?.map(Number) ?? [];
  return sides.length === 3 ? sides : null;
}

/** Two sides count as the same within this (3 and 3.0001 match; 3 and 3.1 don't). */
const SIDE_TOLERANCE_MM = 0.05;

/** Whether these sides include one of `mm` (within SIDE_TOLERANCE_MM). */
export const hasSide = (sides: number[], mm: number) => sides.some((s) => Math.abs(s - mm) <= SIDE_TOLERANCE_MM);

/** A shared side counts only under this (a plate's thickness): strictly less, so 9.99 counts and 10 doesn't. */
const MAX_SHARED_SIDE_MM = 10;

/** Whether a side is small enough to be a plate's thickness. */
export const isThickness = (mm: number) => mm <= MAX_SHARED_SIDE_MM + SIDE_TOLERANCE_MM;

/** The sheet materials cut on the CNC; one run is one sheet, so one family. */
export type CncMaterial = "polycarbonate" | "aluminum";

/**
 * A material's CNC family, or null when it isn't cut from sheet on the CNC.
 * The same patterns as the panel's file rule (extension rowRules.ts
 * fileRuleForMaterial): "Polycarbonate", "Lexan", "PC"; "Aluminum 6061",
 * "Aluminium 7075", "Al 6061", "6061-T6". Printing blends ("PC-ABS") don't count.
 */
export function cncMaterial(material: string | undefined): CncMaterial | null {
  const m = (material ?? "").toLowerCase();
  if (/\b(pla\+?|abs|tpu|petg|pet-g|asa|nylon|pa\s?\d*|onyx|resin|tpe|hips)\b/.test(m)) return null;
  if (/\b(polycarbonate|lexan|pc)\b/.test(m)) return "polycarbonate";
  if (/\b(alumin(i)?um|al\s?\d{4}|\d{4}-t\d+)\b/.test(m)) return "aluminum";
  return null;
}

/**
 * Why parts can't be merged (cncMergeCheck's `problem`). The website shows it
 * in the language picked (workOrders.strings.ts cncProblemText); the server
 * answers with the English `reason`. This file stays free of the website's
 * translations: the server imports it.
 */
export type CncProblem = "fewParts" | "material" | "mixedMaterials" | "sizeUnknown" | "noCommonThickness";

/** Why not, in English (the server's answer; the website shows cncProblemText). */
const REASONS: Record<CncProblem, string> = {
  fewParts: "Pick at least two parts",
  material: "Only polycarbonate or aluminum parts can be CNC merged",
  mixedMaterials: "Polycarbonate and aluminum parts can't be cut in one CNC run",
  sizeUnknown: "Size unknown: publish the BOM again from the extension to save it",
  noCommonThickness: "These parts have no common thickness of 10 mm or less, so they can't be cut in one CNC run",
};

const fail = (problem: CncProblem) => ({ ok: false as const, problem, reason: REASONS[problem] });

/**
 * The CNC merge rule: parts can be cut in one run only when they all share
 * a dimension of 10 mm or less (a plate's thickness), on any axis (3 × 50 × 150,
 * 50 × 3 × 200 and 500 × 200 × 3 all have a 3). Sides of 10 mm or more don't
 * count (3 × 50 × 150 and 4 × 50 × 150 share only 50 and 150: no merge).
 * Returns the shared side in mm (the smallest when several qualify), or
 * null: none in common of 10 mm or less, or a size unknown.
 */
export function sharedSide(rows: Pick<CncPart, "size">[]): number | null {
  const all = rows.map((r) => partSides(r.size));
  if (all.length === 0 || all.some((s) => s === null)) return null;
  const [first, ...rest] = all as number[][];
  const common = first.filter((mm) => isThickness(mm) && rest.every((sides) => hasSide(sides, mm)));
  return common.length ? Math.min(...common) : null;
}

/**
 * Whether these parts can be cut in one CNC run: every size known, every
 * material polycarbonate or aluminum and all the same family (one sheet),
 * and a side of 10 mm or less shared by all (sharedSide). `problem` says why
 * not (`reason`: the same in English).
 */
export function cncMergeCheck(
  rows: CncPart[]
): { ok: true; side: number; material: CncMaterial } | { ok: false; problem: CncProblem; reason: string } {
  if (rows.length < 2) return fail("fewParts");
  const families = new Set(rows.map((r) => cncMaterial(r.material)));
  if (families.has(null)) return fail("material");
  if (families.size > 1) return fail("mixedMaterials");
  if (rows.some((r) => partSides(r.size) === null)) return fail("sizeUnknown");
  const side = sharedSide(rows);
  if (side === null) return fail("noCommonThickness");
  return { ok: true, side, material: [...families][0] as CncMaterial };
}
