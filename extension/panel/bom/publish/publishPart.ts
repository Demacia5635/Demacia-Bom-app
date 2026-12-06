/**
 * Publishing one part on its own (the Part Studio cards, 2026-12-06): the
 * same two phases as Publish BOM for one item (publishTree.ts prepareRow),
 * so a part saved here and one saved by Publish BOM are saved the same way:
 * its edits written to Onshape, its files staged then moved, its record
 * replaced (the server raises the revision when its shape changed). No BOM is
 * written: every BOM that lists the part shows the new record.
 */
import { abortStaging, finishStaging, getPartsByIds, newPublishId, type OnshapeKey } from "../api/bomApi";
import { documentMicroversionReader } from "../load/geometryHash";
import { computeModelVersions, type ModelVersions } from "../load/modelVersions";
import { createLimiter } from "../load/requestPool";
import { REFRESH_CONCURRENCY } from "../load/treeLoader";
import type AssemblyBomRow from "../models/assemblyBomRow";
import { buildOnshapeElementURL, recordIdOf } from "../models/onshapeKeys";
import { editableValues, stampOf } from "../rows/rowRules";
import { describePublishError, lowerFirst } from "./publishErrors";
import { deleteReplaced, prepareRow, type PublishRowContext } from "./publishTree";

export interface PublishPartResult {
  /** The row as saved (its new saved state, revision, files). */
  row: AssemblyBomRow;
  /** Problems that didn't stop it (a file that couldn't be made...). */
  problems: string[];
}

/**
 * The shared publish errors name the BOM's buttons. The Part Studio's are
 * "Refresh" and "Publish to BOM"; from the BOM (Publish ready parts) only the
 * retry is reworded, since Publish BOM would save the whole BOM.
 */
const describer = (fromBom: boolean, item: string) => (err: unknown) => {
  const text = describePublishError(err, fromBom ? "Publish ready parts" : "Publish part", item).replace(/(p)ress Publish BOM again to retry\./gi, (_m, p: string) => `${p === "P" ? "P" : "p"}ublish it again to retry.`);
  return fromBom ? text : text.replaceAll("Press Refresh BOM", "Press Refresh");
};

/** Thrown when it wasn't published; `message` says why (for the dialog). */
export class PublishPartError extends Error {}

/**
 * Saves `row` (a part) as Publish BOM would. `defaultEngineer` is used when
 * the part isn't saved yet and has none. `onStep` reports what it's doing.
 */
export async function publishPart(
  row: AssemblyBomRow,
  opts: { server: string | null; defaultEngineer: string; onStep?: (step: string) => void; fromBom?: boolean }
): Promise<PublishPartResult> {
  const describe = describer(!!opts.fromBom, String(row.catalogNumber || row.name || ""));
  if (row.isAssembly) throw new PublishPartError("Only parts are published here.");
  let current = "Checking which models changed";
  const step = (next: string) => {
    current = next;
    opts.onStep?.(next);
  };
  step(current);
  const versions = await computeModelVersions([row], createLimiter(REFRESH_CONCURRENCY)).catch(
    (): ModelVersions => ({ byRow: new Map(), tree: null })
  );

  // Someone else published it since it was loaded: stop rather than overwrite it.
  const newer = async () => {
    const [fresh] = await getPartsByIds([recordIdOf(row)]);
    const stamp = stampOf(fresh?.updatedAt);
    return !!stamp && stamp !== (row.dbUpdatedAt || "");
  };
  const NEWER = `Not published: someone published "${row.name}" after it was loaded, so publishing now would overwrite their changes. Nothing was changed. Press ${opts.fromBom ? "Refresh BOM" : "Refresh"}, then publish again.`;
  step("Checking for a newer publish");
  if (await newer()) throw new PublishPartError(NEWER);

  const problems: string[] = [];
  const unsavedEdits = new Set<string>();
  const rowUpdates = new Map<string, Partial<AssemblyBomRow>>();
  const staging = newPublishId();
  const ctx: PublishRowContext = {
    rows: [row],
    versions,
    defaultEngineer: opts.defaultEngineer,
    onshapeUrlOf: (k: OnshapeKey) => buildOnshapeElementURL(opts.server, k),
    linksOf: () => ({ parts: [], subAssemblies: [] }),
    problems,
    unsavedEdits,
    rowUpdates,
    geometryAt: documentMicroversionReader(),
    staging,
    stopped: () => false,
  };
  const progress = { step, current: () => current };
  try {
    const prepared = await prepareRow(row, progress, ctx);
    step("Checking for a newer publish");
    if (await newer()) {
      await abortStaging(staging).catch(() => null);
      throw new PublishPartError(NEWER);
    }
    await prepared.commit(progress);
    step("Tidying the files on Drive");
    await finishStaging(staging).catch((err) => problems.push(`Moving the new files to their folders: ${describe(err)}`));
    await deleteReplaced(prepared.toDelete);
  } catch (err) {
    // Nothing half-staged is left: the server keeps files a saved record uses and trashes the rest.
    void abortStaging(staging).catch(() => {});
    if (err instanceof PublishPartError) throw err;
    throw new PublishPartError(`"${row.name}" wasn't published: it failed while ${lowerFirst(current)}: ${describe(err)}`);
  }

  const saved: AssemblyBomRow = { ...row, ...(rowUpdates.get(row.id) ?? {}), source: "db" };
  return {
    row: {
      ...saved,
      // The database now holds what's shown; Onshape too, unless writing the edits failed.
      baseline: editableValues(saved),
      loaded: unsavedEdits.has(row.id) ? row.loaded : editableValues(saved),
      modified: [],
    },
    problems,
  };
}
