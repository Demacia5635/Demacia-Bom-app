/**
 * Rules for the panel's BOM rows: which cells are editable and how edits are
 * tracked against what was loaded or saved, which rows are bought (standard,
 * vendor) or locked, and the material -> files defaults.
 */
import type AssemblyBomRow from "../models/assemblyBomRow";
import { CATALOG_NUMBER_FORMAT } from "../../../../shared/util/parts/catalogNumbers";
import { tCommon } from "../../i18n/texts/common";
import { tRows } from "../../i18n/texts/rows";
import { subscribeLanguage } from "../../i18n/language";
import { isBoughtRow, isBoughtPick, partTypeLabel, partTypeOf, partTypeOfRecord } from "./partType";

/** Cells the user may edit (saved to the database on Publish BOM). */
export const EDITABLE_FIELDS = [
  "name",
  "catalogNumber",
  "engineer",
  "material",
  "price",
  "comments",
  "wantStl",
  "wantParasolid",
  "partType",
];

/**
 * The table's column name for each editable cell (for lists of changes), in
 * the language at the time it is read (each one is a getter).
 */
export const FIELD_LABELS: Record<string, string> = {};
for (const [field, label] of Object.entries({
  name: () => tRows("labelName"),
  catalogNumber: () => tRows("labelCatalogNumber"),
  engineer: () => tRows("labelEngineer"),
  material: () => tRows("labelMaterial"),
  price: () => tRows("labelPrice"),
  comments: () => tRows("labelComments"),
  wantStl: () => "STL",
  wantParasolid: () => "Parasolid",
  partType: () => tRows("labelPartType"),
})) {
  Object.defineProperty(FIELD_LABELS, field, { get: label, enumerable: true });
}

/** An edited cell's value as shown in a list of changes. */
export function describeFieldValue(field: string, value: unknown): string {
  if (BOOLEAN_FIELDS.has(field)) return tCommon(value ? "yes" : "no");
  const text = String(value ?? "").trim();
  if (field === "partType") return partTypeLabel(text);
  if (field === "engineer") return text === "" ? tCommon("empty") : engineerText(text);
  return text === "" ? tCommon("empty") : text;
}

/** An engineer as shown: the stored "Standard Part" reads as "Standard item" (display only; the value stays). */
export function engineerText(value: string): string {
  return value === STANDARD_PART_ENGINEER ? tRows("standardPartEngineer") : value;
}

/**
 * A material set here is saved to the database only: the Onshape model keeps
 * its own material (mass, appearance). Shown when it's edited and in the
 * Publish dialog's Changes list.
 */
export let MATERIAL_IN_ONSHAPE_NOTE = tRows("materialInOnshape");

/** Parts whose material this edit changed (from `before` to `after`, by row ID). */
export function materialEditedParts(before: AssemblyBomRow[], after: AssemblyBomRow[]): AssemblyBomRow[] {
  const was = new Map(before.map((r) => [r.id, r.material]));
  return after.filter((r) => !r.isAssembly && was.has(r.id) && !sameValue("material", was.get(r.id), r.material));
}

/**
 * Edited cells that are NOT written back to Onshape (they live only in the
 * database). The engineer is set only in the BOM (the user's rule, 2026-12-04).
 */
export const DATABASE_ONLY_FIELDS = new Set(["material", "engineer", "wantStl", "wantParasolid", "partType"]);

/** Checkbox cells: compared as true/false. */
const BOOLEAN_FIELDS = new Set(["wantStl", "wantParasolid"]);

/**
 * Which files a material calls for: 3D-printing plastics -> STL; aluminum and
 * polycarbonate (cut from sheet on the CNC) -> Parasolid; acetal/Delrin/POM ->
 * neither. Null for a material with no rule.
 */
export function fileRuleForMaterial(material: string): { wantStl: boolean; wantParasolid: boolean } | null {
  const m = material.toLowerCase();
  if (/\b(delrin|acetal|pom|polyoxymethylene)\b/.test(m)) return { wantStl: false, wantParasolid: false };
  // Printing plastics first, so a printing blend like "PC-ABS" stays STL.
  if (/\b(pla\+?|abs|tpu|petg|pet-g|asa|nylon|pa\s?\d*|onyx|resin|tpe|hips)\b/.test(m)) {
    return { wantStl: true, wantParasolid: false };
  }
  if (/\b(polycarbonate|lexan|pc)\b/.test(m)) return { wantStl: false, wantParasolid: true };
  if (/\b(alumin(i)?um|al\s?\d{4}|\d{4}-t\d+)\b/.test(m)) return { wantStl: false, wantParasolid: true };
  return null;
}

/**
 * A part's STL / Parasolid ticks when the panel loads it: the choice saved in
 * the database; without one, its material's rule (polycarbonate -> Parasolid,
 * ...), also for a part saved before choices existed; for a material with no
 * rule, the files such a part already has (none for a new part). Bought
 * parts: neither.
 */
export function initialFileChoice(
  saved: { wantStl?: boolean; wantParasolid?: boolean; stlLink?: string; parasolidLink?: string } | null | undefined,
  material: string,
  standard: boolean
): { wantStl: boolean; wantParasolid: boolean } {
  if (standard) return { wantStl: false, wantParasolid: false };
  if (saved && (typeof saved.wantStl === "boolean" || typeof saved.wantParasolid === "boolean")) {
    return { wantStl: !!saved.wantStl, wantParasolid: !!saved.wantParasolid };
  }
  const rule = fileRuleForMaterial(material);
  if (rule) return rule;
  return saved ? { wantStl: !!saved.stlLink, wantParasolid: !!saved.parasolidLink } : { wantStl: false, wantParasolid: false };
}

export type FieldValues = Record<string, string | number>;

/** The editable cells of a row. */
export function editableValues(row: AssemblyBomRow): FieldValues {
  const r = row as unknown as Record<string, unknown>;
  return Object.fromEntries(EDITABLE_FIELDS.map((k) => [k, (k === "partType" ? partTypeOf(row) : r[k] ?? "") as string | number]));
}

/** Equal for display purposes: trimmed text; for price, 0 and empty are the same. */
export function sameValue(field: string, a: unknown, b: unknown): boolean {
  if (field === "price") return (Number(a) || 0) === (Number(b) || 0);
  if (BOOLEAN_FIELDS.has(field)) return Boolean(a) === Boolean(b);
  return String(a ?? "").trim() === String(b ?? "").trim();
}

/**
 * Parts without a revision, the server's rule (server/controllers/parts/partRevision.ts)
 * and the website's: bought ones (Standard or Purchased, partType.ts).
 */
export function hasNoRevision(part: Pick<AssemblyBomRow, "partType" | "isStandardContent">): boolean {
  return isBoughtRow(part);
}

/**
 * What the Revision column shows for a part: the server's number, "—" for a
 * part without a revision (hasNoRevision), "new" when it isn't in the database yet. A saved part
 * without a number counts as 1 (the server's rule for parts saved before
 * revisions); an old manual text value is shown as it is.
 */
export function revisionLabel(saved: { revision?: unknown } | null | undefined, standard: boolean): string {
  if (standard) return "—";
  if (!saved) return "new";
  const r = saved.revision;
  return r === undefined || r === null || r === "" ? "1" : String(r);
}

/**
 * The Changes list's line for a part's revision. The revision goes up ONLY
 * when the part's shape changes (the user's rule: only what makes its G-code
 * invalid): its fingerprint read now (`currentShape`, geometryHash.ts)
 * differs from the saved one. Material, name, catalog number, files... never.
 * A part unmarked as standard starts at 1. null when there's nothing to say:
 * assemblies, bought parts, parts not saved yet (they start at 1), no saved
 * fingerprint (the server doesn't bump then) or the same shape.
 */
export function revisionChange(row: AssemblyBomRow, currentShape?: string): { from: string; to: string } | null {
  if (row.isAssembly || row.source !== "db") return null;
  if (hasNoRevision(row)) return null; // becoming (or staying) bought
  const wasBought = isBoughtPick(partTypeOfRecord({ partType: (row.baseline as Record<string, unknown> | undefined)?.partType }));
  if (wasBought) return { from: "—", to: "1" }; // made again: starts again at 1
  const saved = row.saved?.geometryHash;
  if (!currentShape || !saved || currentShape === saved) return null;
  const current = String(row.revision ?? "");
  const n = /^\d+$/.test(current) ? Number(current) : null;
  return { from: current || "1", to: n !== null ? tRows("revisionShapeChanged", { n: n + 1 }) : tRows("revisionNextShapeChanged") };
}

/** Engineer written for bought items (Standard or Purchased): stored as is, shown as "Standard item" (engineerText). */
export const STANDARD_PART_ENGINEER = "Standard Part";

/**
 * Standard Content and vendor parts come from outside Onshape documents you
 * own: their cells are never editable. A vendor part's Part type still is (a
 * vendor no longer makes it bought: the user's rule, 2026-12-21).
 */
export function isExternalRow(row: AssemblyBomRow): boolean {
  return row.vendor !== "" || !!row.isStandardContent;
}

/** Bought, not made: Part type Standard or Purchased (Standard Content always is). */
export function isStandardRow(row: AssemblyBomRow): boolean {
  return isBoughtRow(row);
}

/** What "Hide bought items" hides (and counts): every bought part (Standard or Purchased). */
export function isHiddenByStandardToggle(row: AssemblyBomRow): boolean {
  return isBoughtRow(row);
}

/**
 * Cells locked: everything for Standard Content, vendor parts and the insides
 * of a bought sub-assembly; for bought items, everything except the Part type
 * (so it can be changed back).
 */
export function isLockedRow(row: AssemblyBomRow): boolean {
  return isExternalRow(row) || isBoughtRow(row) || !!row.insideBought;
}

/**
 * Exempt from the catalog-number rules and the work-order checks: bought
 * items (Standard or Purchased) and the insides of a bought sub-assembly.
 */
export function isExemptRow(row: AssemblyBomRow): boolean {
  return isBoughtRow(row) || !!row.insideBought;
}

/**
 * Whether the Part type can be picked: not for Standard Content (always
 * Standard) or the insides of a bought sub-assembly. (The top assembly has
 * no row, and is always Regular.)
 */
export function canPickPartType(row: AssemblyBomRow): boolean {
  return !row.isStandardContent && !row.insideBought;
}

/**
 * The rows (uses) inside a bought sub-assembly (one marked standard, which a
 * vendor's always is), at any depth. They are the kit's contents: shown under
 * it, but it is ordered and saved as one item.
 */
export function rowsInsideBought(rows: AssemblyBomRow[]): Set<AssemblyBomRow> {
  // Every use of a sub-assembly has its id and its type; its contents are listed once, under that id.
  const boughtIds = new Set(rows.filter((r) => r.isAssembly && isBoughtRow(r)).map((r) => r.id));
  const inside = new Set<AssemblyBomRow>();
  if (boughtIds.size === 0) return inside;
  const parentsOf = new Map<string, (string | null)[]>();
  for (const r of rows) parentsOf.set(r.id, [...(parentsOf.get(r.id) ?? []), r.parentId ?? null]);
  // Whether an assembly id is a bought one or sits inside one (any of its uses).
  const known = new Map<string, boolean>();
  const isBoughtOrInside = (id: string, path: Set<string>): boolean => {
    const done = known.get(id);
    if (done !== undefined) return done;
    if (boughtIds.has(id)) return known.set(id, true), true;
    if (path.has(id)) return false; // contains itself
    const next = new Set(path).add(id);
    const result = (parentsOf.get(id) ?? []).some((p) => p !== null && isBoughtOrInside(p, next));
    known.set(id, result);
    return result;
  };
  for (const r of rows) if (r.parentId && isBoughtOrInside(r.parentId, new Set())) inside.add(r);
  return inside;
}

/** The rows checked and published: all but the insides of bought sub-assemblies. */
export function withoutBoughtInsides(rows: AssemblyBomRow[]): AssemblyBomRow[] {
  const inside = rowsInsideBought(rows);
  return inside.size === 0 ? rows : rows.filter((r) => !inside.has(r));
}

/**
 * For the table: `insideBought` on the rows of items that are only used
 * inside bought sub-assemblies (locked and greyed); the same array when there
 * are none. An item also used elsewhere stays editable there.
 */
export function markBoughtInsides(rows: AssemblyBomRow[]): AssemblyBomRow[] {
  const inside = rowsInsideBought(rows);
  if (inside.size === 0) return rows;
  const usedOutside = new Set(rows.filter((r) => !inside.has(r)).map((r) => r.id));
  return rows.map((r) => (inside.has(r) && !usedOutside.has(r.id) ? { ...r, insideBought: true } : r));
}

/**
 * A made item without a catalog number: Publish BOM waits until it has one
 * (the user's rule, 2026-12-02). Bought items (Standard or Purchased) don't need one.
 */
export function needsCatalogNumber(row: AssemblyBomRow): boolean {
  return !isExemptRow(row) && String(row.catalogNumber ?? "").trim() === "";
}

/** How many made items (each once, wherever it's used) still need a catalog number: what Publish waits for. */
export function countMissingCatalogNumbers(rows: AssemblyBomRow[]): number {
  const seen = new Set<string>();
  let missing = 0;
  for (const row of rows) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    if (needsCatalogNumber(row)) missing++;
  }
  return missing;
}

/** Editable cells of `row` that differ from `against` (none for Standard Content, which isn't editable). */
export function changedFields(row: AssemblyBomRow, against: FieldValues | undefined): string[] {
  if (!against || row.isStandardContent) return [];
  const r = row as unknown as Record<string, unknown>;
  // A vendor part: only its Part type can change.
  const fields = isExternalRow(row) ? ["partType"] : EDITABLE_FIELDS;
  return fields.filter((k) => !sameValue(k, k === "partType" ? partTypeOf(row) : r[k], against[k]));
}

/**
 * A record's updatedAt as an ISO string ("" when none). It arrives as JSON
 * text (or a Date), so it's normalized before comparing.
 */
export function stampOf(updatedAt: unknown): string {
  if (!updatedAt) return "";
  const date = new Date(updatedAt as string);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

/**
 * A catalog number at the start of a name (the user's rule, 2026-12-03): the
 * whole name ("2714-1103"), or followed by a space, "-", "_" or "("
 * ("2714-1103 Drivetrain", "2714-1103_v2", "2714-1103 (old)"). Not a number
 * inside a name ("Spacer for 2714-1103") or with letters stuck to it
 * ("2714-1103A").
 */
const NUMBER_AT_START = /^(\d{4}-\d{4})(?=$|[\s\-_(])/;
export function catalogNumberInName(name: string): string | null {
  const match = NUMBER_AT_START.exec(name.trim());
  return match && CATALOG_NUMBER_FORMAT.test(match[1]) ? match[1] : null;
}

/**
 * An item without a catalog number whose name starts with one gets it as its
 * catalog number. It's an edit (marked, and written to Onshape's Part number
 * on Publish BOM). Never overwrites a number; locked items are left alone.
 * Runs on load (on the final row, after kept edits are put back) and on a
 * panel edit of the name or the number (fillCatalogNumberAfterEdit): emptying
 * the number of a numbered name fills it again (the user's rule, 2026-12-04).
 */
export function fillCatalogNumberFromName(row: AssemblyBomRow): AssemblyBomRow {
  if (isLockedRow(row) || String(row.catalogNumber ?? "").trim()) return row;
  const fromName = catalogNumberInName(String(row.name ?? ""));
  if (!fromName) return row;
  const filled = { ...row, catalogNumber: fromName, catalogNumberFromName: fromName };
  return { ...filled, modified: changedFields(filled, filled.baseline ?? filled.loaded) };
}

/** The Catalog No. cell's tooltip while it holds a number the name filled in (the user's wording, 2026-12-05). */
export let FILLED_FROM_NAME_NOTE = tRows("filledFromName");

// The two notes above are read as values: they follow a language switch.
subscribeLanguage(() => {
  MATERIAL_IN_ONSHAPE_NOTE = tRows("materialInOnshape");
  FILLED_FROM_NAME_NOTE = tRows("filledFromName");
});

/** The catalog number is still the one the name filled in, not published yet. */
export function isFilledFromName(row: AssemblyBomRow): boolean {
  return (
    !!row.catalogNumberFromName &&
    sameValue("catalogNumber", row.catalogNumber, row.catalogNumberFromName) &&
    !!row.modified?.includes("catalogNumber")
  );
}

/**
 * A panel edit (typing, paste, Revert, Take Onshape's) of the name or the
 * catalog number: a name that starts with a number fills an empty catalog
 * number in the same edit, so one undo reverts both. Other edits don't.
 */
export function fillCatalogNumberAfterEdit(before: AssemblyBomRow, after: AssemblyBomRow): AssemblyBomRow {
  const numberEdited = !sameValue("catalogNumber", before.catalogNumber, after.catalogNumber);
  if (!numberEdited && sameValue("name", before.name, after.name)) return after;
  // The user set the number: it isn't the name's any more (unless the fill puts it back).
  if (numberEdited && after.catalogNumberFromName !== undefined) {
    const { catalogNumberFromName: _dropped, ...rest } = after;
    after = rest as AssemblyBomRow;
  }
  return fillCatalogNumberFromName(after);
}

/** Sets baseline/loaded/modified on a freshly loaded row. `saved` = its database values, if saved. */
export function withChangeTracking(row: AssemblyBomRow, saved: FieldValues | null): AssemblyBomRow {
  const loaded = editableValues(row);
  // Fields the database doesn't keep for this item compare against what was loaded.
  const baseline = saved ? { ...loaded, ...saved } : loaded;
  const tracked = { ...row, loaded, baseline };
  return { ...tracked, modified: changedFields(tracked, baseline) };
}

/**
 * A row from a saved copy made before the engineer came from the database
 * only (d9b7ecf): its engineer was Onshape's (often empty) while the database
 * has one. Where the engineer isn't the user's edit (it's what was loaded),
 * the database's is taken, and it stops counting as a change. A real edit to
 * another name, and bought items, are left alone (the user's choice, 2026-12-05).
 */
export function takeSavedEngineer(row: AssemblyBomRow): AssemblyBomRow {
  const saved = String(row.baseline?.engineer ?? "").trim();
  const loaded = row.loaded?.engineer;
  if (isLockedRow(row) || !saved || !row.loaded || !sameValue("engineer", row.engineer, loaded) || sameValue("engineer", row.engineer, saved)) {
    return row;
  }
  return retrackRow({ ...row, engineer: saved, loaded: { ...row.loaded, engineer: saved } });
}

/** Recomputes a row's list of unpublished edits (after parts were combined). */
export const retrackRow = (row: AssemblyBomRow): AssemblyBomRow => ({ ...row, modified: changedFields(row, row.baseline ?? row.loaded) });
