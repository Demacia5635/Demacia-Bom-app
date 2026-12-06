/**
 * "Publish ready parts" in the Publish BOM dialog (the user's choice,
 * 2026-12-06, option A): saves only the part records that have something to
 * publish and nothing to check, each as the Part Studio's Publish does
 * (publishPart). No assembly record is written, so the saved BOMs keep their
 * lines, quantities, pictures and revisions; every saved BOM that uses one of
 * these parts shows its new values. Parts not saved yet get a record that no
 * BOM links to until the next Publish BOM. Pure: no React, no network.
 */
import type { BomModel } from "../../../../shared/util/misc/models";
import type AssemblyBomRow from "../models/assemblyBomRow";
import { membersOf } from "../rows/copyRows";
import { isLockedRow, needsCatalogNumber, revisionChange } from "../rows/rowRules";
import { catalogKey, type SameNumberGroup } from "../rows/sameParts";
import { distinctRows } from "./publishPlan";
import { numbersUsedOutside, type SavedRecords } from "./publishSummary";

export interface ReadyParts {
  /** Published by the button, in tree order, each once. */
  ready: AssemblyBomRow[];
  /** Parts with something to publish but a check or a problem: left as they are. */
  held: AssemblyBomRow[];
}

/**
 * The parts with something to publish (not saved yet, edited, or a changed
 * shape), split into ready and held. Held: no catalog number, one in a
 * Publish check (shared in this tree, or used in the database outside it),
 * a work-order problem, a failed lookup, or copies to combine. Assemblies,
 * Standard Content and vendor parts are left to Publish BOM.
 */
export function readyParts(
  rows: AssemblyBomRow[],
  inputs: {
    groups: SameNumberGroup[];
    savedRecords: SavedRecords;
    rootBomDB: BomModel | null;
    problems: ReadonlyMap<string, unknown>;
    shapes: ReadonlyMap<string, string> | null;
  }
): ReadyParts {
  const checked = new Set([...inputs.groups.map((g) => g.key), ...numbersUsedOutside(inputs.savedRecords, rows, inputs.rootBomDB).keys()]);
  const out: ReadyParts = { ready: [], held: [] };
  for (const row of distinctRows(rows)) {
    if (row.isAssembly || (isLockedRow(row) && !row.markedStandard)) continue;
    const toPublish = row.source !== "db" || (row.modified?.length ?? 0) > 0 || revisionChange(row, inputs.shapes?.get(row.id) ?? undefined) !== null;
    if (!toPublish) continue;
    const held =
      needsCatalogNumber(row) ||
      !!row.lookupProblem ||
      inputs.problems.has(row.id) ||
      membersOf(row).length > 1 ||
      checked.has(catalogKey(row));
    (held ? out.held : out.ready).push(row);
  }
  return out;
}

/**
 * A use of a published part, with what publishing changed on it (its saved
 * state, revision, files...); its place in the tree (parent, quantity,
 * expanded) stays this use's own.
 */
export function withPublished(use: AssemblyBomRow, before: AssemblyBomRow, after: AssemblyBomRow): AssemblyBomRow {
  const next = { ...use } as Record<string, unknown>;
  const was = before as unknown as Record<string, unknown>;
  const now = after as unknown as Record<string, unknown>;
  for (const key of new Set([...Object.keys(was), ...Object.keys(now)])) {
    if (was[key] === now[key]) continue;
    if (key in now) next[key] = now[key];
    else delete next[key];
  }
  return next as unknown as AssemblyBomRow;
}
