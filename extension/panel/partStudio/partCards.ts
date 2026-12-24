/**
 * What a Part Studio card shows, from the same row and rules as the BOM
 * table: its status (new / changed / up to date), what changed since it was
 * published, its problems (the table's work-order checks), and what its
 * Publish dialog asks about. Pure.
 */
import type AssemblyBomRow from "../bom/models/assemblyBomRow";
import { recordIdOf } from "../bom/models/onshapeKeys";
import { findWorkOrderProblems } from "../bom/problems/workOrderProblems";
import { listPublishChecks, type SavedRecords } from "../bom/publish/publishSummary";
import type { PublishCheck } from "../bom/components/dialogs/PublishBomModel";
import { CATALOG_NUMBER_FORMAT } from "../../../shared/util/parts/catalogNumbers";
import { describeFieldValue, FIELD_LABELS, hasNoRevision, isLockedRow, MATERIAL_IN_ONSHAPE_NOTE, needsCatalogNumber } from "../bom/rows/rowRules";
import { normalizeCatalogNumber } from "../bom/rows/sameParts";
import type { SavedExtras } from "./loadPartStudio";
import { tPs as t } from "../i18n/texts/partStudio";

export type CardStatus = "new" | "changed" | "current";

/** One line of a card's "since revision N" list. */
export interface CardChange {
  field: string;
  label: string;
  from: string;
  to: string;
  note?: string;
}

/** What's known about a card beyond its row. */
export interface CardFacts {
  saved?: SavedExtras;
  /** Its own shape differs from the saved one (the revision goes up). */
  shapeChanged?: boolean;
  /** Its Part Studio changed since its files were saved (they're exported again). */
  modelChanged?: boolean;
}

/** Mass as the card shows it: grams, from the row's kilograms. */
/**
 * A card field's hover text: the full value first when the card cuts it off
 * with "…", then the field's own note (its problem, "Click to edit").
 */
export function fieldTitle(value: string, cut: boolean, note?: string): string | undefined {
  const lines = [cut && value ? value : "", note ?? ""].filter(Boolean);
  return lines.length ? lines.join("\n") : undefined;
}

/** True when the element's text runs past its box (shown with "…"). */
export const isCutOff = (el: HTMLElement | null): boolean => !!el && el.scrollWidth > el.clientWidth;

export function formatMass(kg: number | undefined): string {
  if (!kg) return "—";
  const g = kg * 1000;
  return g >= 1000 ? `${(g / 1000).toFixed(2)} kg` : `${g >= 100 ? Math.round(g) : Math.round(g * 10) / 10} g`;
}

/** What differs from the saved record: edits (and Onshape's changes), mass, size, shape. */
export function cardChanges(row: AssemblyBomRow, facts: CardFacts = {}): CardChange[] {
  if (row.source !== "db") return [];
  const was = (row.baseline ?? {}) as Record<string, unknown>;
  const now = row as unknown as Record<string, unknown>;
  const list: CardChange[] = (row.modified ?? []).map((field) => ({
    field,
    label: FIELD_LABELS[field] ?? field,
    from: describeFieldValue(field, was[field]),
    to: describeFieldValue(field, now[field]),
    ...(field === "material" && !isLockedRow(row) ? { note: MATERIAL_IN_ONSHAPE_NOTE } : {}),
  }));
  const saved = facts.saved;
  if (saved && !row.massUnknown && saved.mass !== undefined && Math.abs((saved.mass || 0) - (row.mass || 0)) >= 0.0005) {
    list.push({ field: "mass", label: t("changeMass"), from: formatMass(saved.mass), to: formatMass(row.mass) });
  }
  if (saved?.size && row.size && row.sizeVersion === undefined && saved.size !== row.size) {
    list.push({ field: "size", label: t("changeSize"), from: saved.size, to: row.size });
  }
  if (facts.shapeChanged) list.push({ field: "shape", label: t("changeShape"), from: t("shapeWas"), to: t("shapeNow") });
  return list;
}

export function cardStatus(row: AssemblyBomRow, facts: CardFacts = {}): CardStatus {
  if (row.source !== "db") return "new";
  return cardChanges(row, facts).length > 0 || facts.modelChanged ? "changed" : "current";
}

/** The revision the card shows, and what Publish makes it (only a shape change raises it: the server's rule). */
export function revisionNote(row: AssemblyBomRow, facts: CardFacts = {}): { now: string; next?: string } {
  if (hasNoRevision(row)) return { now: "—" };
  if (row.source !== "db") return { now: "—", next: "1" };
  const now = String(row.revision || "1");
  if (!facts.shapeChanged) return { now };
  const n = /^\d+$/.test(now) ? Number(now) : null;
  return { now, next: n !== null ? String(n + 1) : t("nextRevision") };
}

/** Suppressed: a helper part that never goes into an assembly (by its Onshape part ID). */
export const isSuppressed = (row: AssemblyBomRow, suppressed: ReadonlySet<string> | null | undefined): boolean =>
  !!suppressed?.has(row.entityID);

/** What a card with the same number as others suggests, besides renumbering (in the language now). */
const sameNumberHint = (): string => t("sameNumberHint");

/**
 * Each card's problems by field (the BOM table's work-order checks; no
 * assembly around them). Suppressed parts have none, and don't count in
 * the others' checks (the user's rule, 2026-12-06).
 */
export function cardProblems(rows: AssemblyBomRow[], defaultEngineer: string, suppressed?: ReadonlySet<string> | null): Map<string, Map<string, string>> {
  // No top assembly: an empty number skips the placement rules (they need a parent).
  return findWorkOrderProblems(
    rows.filter((r) => !isSuppressed(r, suppressed)),
    { name: "", number: "" },
    defaultEngineer,
    sameNumberHint()
  );
}

/**
 * Why Publish can't run for this card, if it can't: no catalog number, one
 * that isn't a catalog number, or one another part of this Part Studio has
 * (the database keeps one part per number).
 */
export function publishBlocker(row: AssemblyBomRow, rows: AssemblyBomRow[], suppressed?: ReadonlySet<string> | null): string | null {
  if (isSuppressed(row, suppressed)) return t("blockSuppressed");
  if (row.isStandardContent || row.insideBought) return t("blockLocked");
  if (needsCatalogNumber(row)) return t("blockNoNumber");
  const number = String(row.catalogNumber ?? "").trim();
  if (!isLockedRow(row) && !CATALOG_NUMBER_FORMAT.test(number)) return t("blockBadNumber", { number });
  const key = normalizeCatalogNumber(number);
  const twin = key ? rows.find((r) => r.id !== row.id && !isLockedRow(r) && !isSuppressed(r, suppressed) && normalizeCatalogNumber(r.catalogNumber) === key) : undefined;
  if (twin) return t("blockTwin", { number, name: twin.name });
  return null;
}

/**
 * Whether the record found for this part is saved under another Onshape part.
 * Its id keeps the part ID it was first saved under, which Onshape can change
 * later (the record then already points here: 2714-3006 is RBJD in its id
 * but RRJD in onshapeID, 2026-12-06), so compare where it is saved now
 * (row.recordKey, from onshapeID). A record with no onshapeID can't be
 * placed: it still warns.
 */
function savedElsewhere(row: AssemblyBomRow): boolean {
  if (!row.recordId || row.recordId === row.id) return false;
  return row.recordKey === undefined || row.recordKey !== row.id;
}

/**
 * What the Publish dialog asks before saving one part: its number already
 * used by another saved item (the BOM's own check), or its record found by
 * catalog number under another Onshape part (publishing moves it here).
 */
export function partPublishChecks(row: AssemblyBomRow, savedRecords: SavedRecords | "failed" | null): PublishCheck[] {
  const checks = listPublishChecks([], savedRecords, [row], null);
  if (savedElsewhere(row)) {
    checks.push({
      kind: "warning",
      text: t("savedElsewhere", { number: String(row.catalogNumber ?? "") }),
    });
  }
  return checks;
}

/** The record a card publishes to (its own, or the one found by its catalog number). */
export const cardRecordId = (row: AssemblyBomRow): string => recordIdOf(row);

/** What "Publish all" does with the Part Studio's cards. */
export interface PublishAllPlan {
  /** New or changed, not suppressed, nothing blocking: published in Onshape's order. */
  ready: AssemblyBomRow[];
  /** New or changed but left out, and why (shown in the dialog). */
  skipped: { row: AssemblyBomRow; why: string }[];
}

/**
 * The parts "Publish ready" leaves out of a Publish all (the user's request,
 * 2026-12-06): any with a warning in the dialog (`warned`: its catalog number
 * used elsewhere, its record under another part) or a problem on its card.
 * The rest publish with no tick needed.
 */
export function heldBack(plan: PublishAllPlan, warned: ReadonlySet<string>, problems: ReadonlyMap<string, unknown>): Set<string> {
  return new Set(plan.ready.filter((r) => warned.has(r.id) || problems.has(r.id)).map((r) => r.id));
}

/**
 * The cards "Publish all" publishes: every New or Changed card that a single
 * Publish would accept. Suppressed parts and cards with a blocking problem
 * (no catalog number, a bad one, one shared in this Part Studio) are skipped
 * with the reason; up-to-date cards aren't listed.
 */
export function publishAllPlan(
  rows: AssemblyBomRow[],
  factsOf: (row: AssemblyBomRow) => CardFacts,
  suppressed?: ReadonlySet<string> | null
): PublishAllPlan {
  const plan: PublishAllPlan = { ready: [], skipped: [] };
  for (const row of rows) {
    if (cardStatus(row, factsOf(row)) === "current") continue;
    if (isSuppressed(row, suppressed)) {
      plan.skipped.push({ row, why: t("skipSuppressed") });
      continue;
    }
    const blocked = publishBlocker(row, rows, suppressed);
    if (blocked) plan.skipped.push({ row, why: blocked });
    else plan.ready.push(row);
  }
  return plan;
}
