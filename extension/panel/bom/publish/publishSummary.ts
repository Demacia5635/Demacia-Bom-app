/**
 * What the Publish dialog shows about the tree on screen: its preview counts,
 * the list of changes, and the catalog-number checks. Pure (moved out of
 * BomPage.tsx unchanged).
 */
import type { BomModel, PartModel } from "../../../../shared/util/misc/models";
import type { PublishChange, PublishCheck, PublishPreview } from "../components/dialogs/PublishBomModel";
import type AssemblyBomRow from "../models/assemblyBomRow";
import { recordIdOf } from "../models/onshapeKeys";
import { membersOf, pickRecordRow } from "../rows/copyRows";
import { describeFieldValue, FIELD_LABELS, isStandardRow, MATERIAL_IN_ONSHAPE_NOTE, revisionChange } from "../rows/rowRules";
import { isBoughtPick, partTypeOfRecord } from "../rows/partType";
import { catalogKey, type findSameNumberGroups, isGrouped, itemsText, normalizeCatalogNumber, quotedList } from "../rows/sameParts";
import { distinctRows } from "./publishPlan";
import { tPublish } from "../../i18n/texts/publish";

/** Every saved part and assembly (read when the Publish dialog opens). */
export interface SavedRecords {
  parts: PartModel[];
  boms: BomModel[];
}

/**
 * Publish preview: counts what Publish BOM will do with the tree on screen.
 * Same item rules as runPublish (a part used in several places once;
 * Standard Content gets no STL / Parasolid).
 */
export function buildPublishPreview(rows: AssemblyBomRow[], rootIsPublished: boolean): PublishPreview {
  const items = distinctRows(rows);
  const preview: PublishPreview = {
    items: 1 + items.length,
    newItems: (rootIsPublished ? 0 : 1) + items.filter((r) => r.source !== "db").length,
    editedCells: rows.reduce((n, r) => n + (r.modified?.length ?? 0), 0),
    stl: 0,
    parasolid: 0,
    newFiles: 0,
    filesToDelete: 0,
  };
  for (const r of items) {
    if (r.isAssembly) continue;
    const wantStl = !isStandardRow(r) && !!r.wantStl;
    const wantParasolid = !isStandardRow(r) && !!r.wantParasolid;
    if (wantStl) preview.stl++;
    if (wantParasolid) preview.parasolid++;
    if (wantStl && !r.saved?.stlLink) preview.newFiles++;
    if (wantParasolid && !r.saved?.parasolidLink) preview.newFiles++;
    if (!wantStl && r.saved?.stlLink) preview.filesToDelete++;
    if (!wantParasolid && r.saved?.parasolidLink) preview.filesToDelete++;
  }
  return preview;
}

/** Every edited cell of the items Publish will save, for the dialog's "Changes" list (`publishShapes`: shapes read when it opened). */
export function listPublishChanges(rows: AssemblyBomRow[], publishShapes: ReadonlyMap<string, string> | null): PublishChange[] {
  const list: PublishChange[] = [];
  for (const r of distinctRows(rows)) {
    const was = (r.baseline ?? r.loaded ?? {}) as Record<string, unknown>;
    const now = r as unknown as Record<string, unknown>;
    for (const field of r.modified ?? []) {
      list.push({
        item: String(r.name ?? ""),
        field: FIELD_LABELS[field] ?? field,
        from: describeFieldValue(field, was[field]),
        to: describeFieldValue(field, now[field]),
        ...(field === "material" && !r.isAssembly ? { note: MATERIAL_IN_ONSHAPE_NOTE } : {}),
      });
    }
    // The part's revision: up only when its shape changed (read when the dialog opened).
    const revision = revisionChange(r, publishShapes?.get(r.id));
    if (revision) list.push({ item: String(r.name ?? ""), field: tPublish("revisionLabel"), ...revision });
  }
  return list;
}

/** What the Publish dialog asks about: catalog numbers shared in this tree, and ones already used in the database. */
export function listPublishChecks(
  sameNumberGroups: ReturnType<typeof findSameNumberGroups>,
  savedRecords: SavedRecords | "failed" | null,
  rows: AssemblyBomRow[],
  rootBomDB: BomModel | null
): PublishCheck[] {
  const checks: PublishCheck[] = [];
  for (const g of sameNumberGroups) {
    const names = quotedList([...new Set(g.items.map((i) => String(i.name ?? "").trim()))]);
    if (g.kind === "copies") {
      checks.push({ kind: "combine", text: tPublish("checkCopies", { number: g.catalogNumber, n: g.items.length, names }) });
    } else if (g.combinable) {
      const kept = pickRecordRow(g.items.flatMap(membersOf)).name;
      checks.push({ kind: "combine", text: tPublish("checkCombinable", { number: g.catalogNumber, items: itemsText(g.items), kept: String(kept ?? "") }) });
    } else {
      checks.push({ kind: "warning", text: tPublish("checkWithAssembly", { number: g.catalogNumber, items: itemsText(g.items) }) });
    }
  }
  if (savedRecords === "failed") {
    checks.push({ kind: "note", text: tPublish("checkFailed") });
  } else if (savedRecords) {
    for (const { number, items } of numbersUsedOutside(savedRecords, rows, rootBomDB).values()) {
      checks.push({ kind: "warning", text: tPublish("checkUsedOutside", { number, items: itemsText(items) }) });
    }
  }
  return checks;
}

/**
 * This tree's catalog numbers that saved records outside it already use (by
 * normalised number): the number as written here and those records (name, and whether it's an assembly).
 */
export function numbersUsedOutside(savedRecords: SavedRecords, rows: AssemblyBomRow[], rootBomDB: BomModel | null): Map<string, { number: string; items: { name: string; isAssembly: boolean }[] }> {
  // Catalog numbers of this tree, and the records that are this tree's own.
  const numbersHere = new Map<string, string>();
  for (const r of rows) if (isGrouped(r)) numbersHere.set(catalogKey(r), String(r.catalogNumber ?? "").trim());
  const ownIds = new Set(rows.flatMap((r) => membersOf(r).map(recordIdOf)));
  if (rootBomDB?.id) ownIds.add(rootBomDB.id);
  const usedBy = new Map<string, { number: string; items: { name: string; isAssembly: boolean }[] }>();
  const boms = new Set<unknown>(savedRecords.boms);
  const records = [...savedRecords.parts, ...savedRecords.boms] as Array<PartModel & { markedStandard?: boolean; partType?: unknown }>;
  for (const rec of records) {
    if (!rec?.id || ownIds.has(rec.id) || isBoughtPick(partTypeOfRecord(rec))) continue;
    const key = normalizeCatalogNumber(rec.catalogNumber);
    const number = numbersHere.get(key);
    if (number === undefined) continue;
    const entry = usedBy.get(key) ?? { number, items: [] };
    const name = String(rec.name ?? rec.id).trim();
    const isAssembly = boms.has(rec);
    if (!entry.items.some((i) => i.name === name && i.isAssembly === isAssembly)) entry.items.push({ name, isAssembly });
    usedBy.set(key, entry);
  }
  return usedBy;
}
