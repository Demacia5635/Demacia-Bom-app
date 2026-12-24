/**
 * Publish BOM, item by item, in two phases, so a publish can be stopped and
 * nothing is ever half-saved by stopping:
 * 1. prepareRow: everything read from Onshape (files exported, size, shape),
 *    and the new files uploaded into this publish's staging folder on Drive.
 *    Nothing is written to the database or to Onshape; the old files stay.
 *    Stopping here = the staging folder is trashed, nothing else changed.
 * 2. the prepared row's commit (only once every item is prepared): its edits
 *    written back to Onshape and its record saved. BomPage commits
 *    children before parents (publishPlan.ts), the top assembly last, then
 *    moves the staged files to their folders and trashes the replaced ones.
 */
import type AssemblyBomRow from "../models/assemblyBomRow";
import {
  deleteDriveFile,
  syncBomThumbnailToDrive,
  syncPartFilesToDrive,
  updateOnshapeBomMetadata,
  updateOnshapePartMetadata,
  upsertBomById,
  upsertPartById,
  type OnshapeKey,
} from "../api/bomApi";
import { membersOf } from "../rows/copyRows";
import { assemblyPictureVersion, partFilesVersion, type ModelVersions } from "../load/modelVersions";
import { configurationForServer, keyOf, keyString, recordIdOf } from "../models/onshapeKeys";
import { documentMicroversionReader, readGeometryHash } from "../load/geometryHash";
import { isSavedSizeStale, needsSize, readPartSize } from "../load/partSize";
import { describePublishError } from "./publishErrors";
import type { linkArrays } from "./publishPlan";
import { changedFields, DATABASE_ONLY_FIELDS, hasNoRevision, isStandardRow, revisionLabel, stampOf, STANDARD_PART_ENGINEER } from "../rows/rowRules";
import { isBoughtRow, partTypeOf } from "../rows/partType";
import { isOldStl, STL_UNITS, stlUnitsToSend } from "./stlUnits";
import { tPublish } from "../../i18n/texts/publish";

/**
 * Items (parts / sub-assemblies) worked on at once. Each part exports its
 * thumbnail, STL and Parasolid together, so this is up to 3x as many Onshape
 * exports in flight.
 */
export const PUBLISH_CONCURRENCY = 5;

/** Thrown by a step once the user stopped the publish (no new step starts). */
const PUBLISH_STOPPED = { stopped: true, message: "Publishing was stopped" } as const;
export const isPublishStopped = (err: unknown) => (err as { stopped?: unknown })?.stopped === true;

/** New Drive file if one was made, else the saved one; remembers the replaced file. */
export function replaceFile(oldId: string | undefined, newId: string | null, toDelete: string[]): string {
  if (newId && oldId && oldId !== newId) toDelete.push(oldId);
  return newId || oldId || "";
}
/** Deletes replaced files once every record pointing at the new ones is saved. */
export async function deleteReplaced(ids: string[]): Promise<void> {
  for (const id of ids) {
    if (!(await deleteDriveFile(id))) console.warn(`[publish] could not delete replaced Drive file ${id}`);
  }
}

/** " - about 2 min left" for the progress line ("" when unknown). */
export function timeLeftSuffix(secondsLeft: number | undefined): string {
  if (secondsLeft === undefined) return "";
  if (secondsLeft < 60) return tPublish("lessThanMinuteLeft");
  return tPublish("minutesLeft", { n: Math.round(secondsLeft / 60) });
}

/** What an item's progress line can say (BomPage's publish progress). */
interface PublishStep {
  step(next: string): void;
  /** The step it is on, for saying where a failure happened. */
  current(): string;
  /** It has `steps` more steps to do (the progress bar's partial credit, publishFill.ts). */
  plan?(steps: number): void;
  /** One of those steps finished. */
  stepDone?(): void;
}

/** What publishing one item needs from the whole publish, and what it reports back. */
export interface PublishRowContext {
  /** Every row of the tree (a combined part's edits go to each of its uses). */
  rows: AssemblyBomRow[];
  versions: ModelVersions;
  /** The dialog's Default engineer (for items not in the database yet). */
  defaultEngineer: string;
  /** The Onshape page of a tab, on the panel's Onshape host. */
  onshapeUrlOf: (k: OnshapeKey) => string;
  /** An assembly's links to the items in it, by its row ID. */
  linksOf: (parentRowId: string) => ReturnType<typeof linkArrays>;
  /** Problems that don't stop the publish (e.g. a file that couldn't be made), reported at the end. */
  problems: string[];
  /** Rows whose edits couldn't be written to Onshape (they stay marked). */
  unsavedEdits: Set<string>;
  /** What changed per row, applied to the table at the end. */
  rowUpdates: Map<string, Partial<AssemblyBomRow>>;
  /** Where parts' shapes are read (geometryHash): one document microversion per workspace for this publish. */
  geometryAt: ReturnType<typeof documentMicroversionReader>;
  /** This publish's staging folder on Drive (its new files wait there until the save). */
  staging: string;
  /** The user pressed "Stop publishing": no new step starts. */
  stopped: () => boolean;
}

/** A row ready to save: its new files are staged, `commit` writes it (phase 2). */
export interface PreparedRow {
  row: AssemblyBomRow;
  /** Writes its edits to Onshape and saves its record. */
  commit: (progress: PublishStep) => Promise<void>;
  /** Old Drive files its record no longer uses once saved (trashed after every save). */
  toDelete: string[];
  /** The new files it staged (deleted if it isn't saved after all). */
  uploaded: string[];
}

const checkStop = (ctx: PublishRowContext) => {
  if (ctx.stopped()) throw PUBLISH_STOPPED;
};

/** Cells changed from what was loaded from Onshape go to Onshape (in the save phase). */
async function writeEditsToOnshape(row: AssemblyBomRow, key: OnshapeKey, progress: PublishStep, ctx: PublishRowContext): Promise<void> {
  const edited = changedFields(row, row.loaded);
  if (edited.length > 0 && row.vendor === "") {
    progress.step(tPublish("stepWriteOnshape"));
    const values_ = row as unknown as Record<string, unknown>;
    try {
      if (row.isAssembly) {
        const data: Record<string, unknown> = {};
        if (edited.includes("name")) data.name = row.name;
        if (edited.includes("catalogNumber")) data["part number"] = row.catalogNumber;
        if (Object.keys(data).length > 0) await updateOnshapeBomMetadata(key, data);
      } else {
        // Material (a library reference in Onshape) and the file choices are database-only.
        const data = Object.fromEntries(edited.filter((k) => !DATABASE_ONLY_FIELDS.has(k)).map((k) => [k, values_[k]]));
        // A combined part: every copy gets the edits, under every parent it's used in (copyRows.ts).
        if (Object.keys(data).length > 0) {
          const targets = new Map<string, { key: OnshapeKey; partID: string }>();
          for (const use of ctx.rows) {
            if (use.id !== row.id) continue;
            for (const m of membersOf(use)) {
              const copyKey = keyOf(m);
              targets.set(`${keyString(copyKey)}/${m.entityID}`, { key: copyKey, partID: m.entityID });
            }
          }
          for (const t of targets.values()) await updateOnshapePartMetadata(t.key, t.partID, data);
        }
      }
    } catch (err: any) {
      ctx.unsavedEdits.add(row.id);
      ctx.problems.push(tPublish("writeEditsFailed", { name: String(row.name ?? ""), error: describePublishError(err, "Writing edits to Onshape", String(row.catalogNumber || row.name || "")) }));
    }
  }
}

/** The engineer saved for an item. */
function engineerToSave(row: AssemblyBomRow, ctx: PublishRowContext): string {
  // ("Standard Part" left over from a standard mark that was removed counts as none.)
  // The default engineer is only for items not in the database yet; a saved
  // item keeps its engineer. An emptied Default engineer means none.
  const ownEngineer = row.engineer === STANDARD_PART_ENGINEER ? "" : row.engineer;
  return isStandardRow(row)
    ? STANDARD_PART_ENGINEER
    : row.vendor !== ""
      ? row.vendor
      : ownEngineer || (row.source === "db" ? "" : ctx.defaultEngineer);
}

/** An assembly's picture, staged when its tree changed (else the saved one is kept). */
async function prepareAssemblyThumbnail(row: AssemblyBomRow, key: OnshapeKey, progress: PublishStep, ctx: PublishRowContext) {
  // The picture shows the parts under it: re-rendered only when something in its own subtree changed.
  const version = assemblyPictureVersion(row, ctx.versions);
  const unchanged = !!version && row.saved?.filesModelVersion === version && !!row.saved?.avatarID;
  let avatar: string | null = null;
  if (!unchanged) {
    checkStop(ctx);
    progress.plan?.(1);
    progress.step(tPublish("stepThumbnail"));
    avatar = await syncBomThumbnailToDrive(key, row.name, ctx.staging);
    progress.stepDone?.();
    if (!avatar) ctx.problems.push(tPublish("thumbnailOf", { name: String(row.name ?? "") }));
  }
  return { unchanged, avatar, version };
}

/** A sub-assembly marked standard: its assembly record and a part record with the same id. */
async function prepareStandardAssembly(
  row: AssemblyBomRow,
  key: OnshapeKey,
  engineer: string,
  toDelete: string[],
  uploaded: string[],
  progress: PublishStep,
  ctx: PublishRowContext
): Promise<PreparedRow["commit"]> {
  // A sub-assembly marked standard (a motor...): one bought item. Its
  // assembly record keeps the mark (so Refresh BOM doesn't load its
  // insides); a part record with the same id lists it in its parents'
  // parts, so the website and work orders show it as one purchased part.
  const { unchanged, avatar, version: pictureVersion } = await prepareAssemblyThumbnail(row, key, progress, ctx);
  if (avatar) uploaded.push(avatar);
  const avatarID = replaceFile(row.saved?.avatarID, avatar, toDelete);
  const filesModelVersion = !unchanged && !avatar ? "" : pictureVersion ?? "";
  return async (commitProgress) => {
    commitProgress.step(tPublish("stepSaveDb"));
    const savedBom = await upsertBomById(row.id, {
      published: true, // part of a publish: the server sets publishedAt
      id: row.id,
      name: row.name,
      catalogNumber: row.catalogNumber,
      comments: row.comments,
      engineer,
      onshapeURL: ctx.onshapeUrlOf(key),
      avatarID,
      filesModelVersion,
      onshapeID: { ...key, bomID: row.entityID },
      vendor: row.vendor,
      // The server reads partType (#44); the old mark is kept for older readers.
      partType: partTypeOf(row),
      markedStandard: true,
    });
    commitProgress.step(tPublish("stepSaveStandard"));
    await upsertPartById(row.id, {
      id: row.id,
      name: row.name,
      catalogNumber: row.catalogNumber,
      comments: row.comments,
      engineer,
      avatarID,
      stlLink: "",
      parasolidLink: "",
      onshapeURL: "",
      onshapeID: { ...key, partID: row.entityID },
      vendor: row.vendor,
      isStandardContent: true,
      partType: partTypeOf(row),
      markedStandard: true,
      wantStl: false,
      wantParasolid: false,
      filesModelVersion,
    });
    ctx.rowUpdates.set(row.id, {
      engineer,
      saved: { avatarID, filesModelVersion: filesModelVersion || undefined },
      dbUpdatedAt: stampOf(savedBom?.updatedAt),
    });
  };
}

/** A sub-assembly: its record, with links to the items in it and a fresh picture when its tree changed. */
async function prepareAssembly(
  row: AssemblyBomRow,
  key: OnshapeKey,
  engineer: string,
  toDelete: string[],
  uploaded: string[],
  progress: PublishStep,
  ctx: PublishRowContext
): Promise<PreparedRow["commit"]> {
  const { unchanged, avatar, version: pictureVersion } = await prepareAssemblyThumbnail(row, key, progress, ctx);
  if (avatar) uploaded.push(avatar);
  const avatarID = replaceFile(row.saved?.avatarID, avatar, toDelete);
  return async (commitProgress) => {
    const links = ctx.linksOf(row.id);
    commitProgress.step(tPublish("stepSaveDb"));
    const savedBom = await upsertBomById(row.id, {
      published: true, // part of a publish: the server sets publishedAt
      id: row.id,
      name: row.name,
      catalogNumber: row.catalogNumber,
      comments: row.comments,
      engineer,
      parts: links.parts,
      subAssemblies: links.subAssemblies,
      onshapeURL: ctx.onshapeUrlOf(key),
      avatarID,
      // A failed render leaves no version, so the next publish tries again.
      filesModelVersion: !unchanged && !avatar ? "" : pictureVersion ?? "",
      onshapeID: {
        ...key,
        bomID: row.entityID,
      },
      vendor: row.vendor,
      partType: "regular",
      markedStandard: false,
    });
    // Saved as a bought item before and Regular now: the part record it was
    // listed as is left in place (never deleted here: its price and comments
    // stay; Data Health can tidy it up later).
    ctx.rowUpdates.set(row.id, {
      saved: { avatarID, filesModelVersion: !unchanged && !avatar ? undefined : pictureVersion ?? undefined },
      dbUpdatedAt: stampOf(savedBom?.updatedAt),
    });
  };
}

/** A part: its files (exported when its model changed or newly ticked), size, shape; its record on commit. */
async function preparePart(
  row: AssemblyBomRow,
  key: OnshapeKey,
  engineer: string,
  toDelete: string[],
  uploaded: string[],
  progress: PublishStep,
  ctx: PublishRowContext
): Promise<PreparedRow["commit"]> {
  // Standard Content (screws, nuts...) and Standard / Purchased parts are bought,
  // not made: no STL / Parasolid / Onshape link. Other parts keep the files
  // ticked in the STL / Parasolid columns.
  const standard = isStandardRow(row);
  const wantStl = !standard && !!row.wantStl;
  const wantParasolid = !standard && !!row.wantParasolid;

  // Files made from the same model version are kept; only changed models,
  // missing files and newly ticked ones are exported.
  const version = partFilesVersion(row, ctx.versions);
  const unchanged = !!version && row.saved?.filesModelVersion === version;
  // The Part Studio changed (any edit in it does), but maybe not this part: its
  // shape fingerprint is read first (the read publish makes anyway), and an
  // unchanged shape keeps the saved files. A colour-only change doesn't change
  // the fingerprint, so its thumbnail stays the old colour until the shape
  // changes (accepted, 2026-12-24); STL / Parasolid have no colour.
  let shapeRead = false;
  let shapeHash = "";
  if (!standard && !unchanged && version && row.saved?.filesModelVersion && row.saved?.geometryHash) {
    checkStop(ctx);
    progress.plan?.(1);
    progress.step(tPublish("stepShape"));
    shapeHash = await readGeometryHash(row, ctx.geometryAt).catch(() => "");
    progress.stepDone?.();
    shapeRead = true;
  }
  // Bought (Standard Content, Standard, Purchased): only a thumbnail, and
  // these don't change. A saved one is kept unless the part now comes from
  // another fixed version (a version or microversion reference, "v:" / "m:");
  // a workspace's marker moves with any edit there, so it doesn't count.
  // A bought part drawn in the team's own workspace keeps its old picture
  // even if its shape is edited (accepted, 2026-12-24).
  const fixedRef = (v: string | null | undefined) => !!v && /^[vm]:/.test(v);
  const boughtPictureKept =
    standard && !!row.saved?.avatarID && !(fixedRef(version) && fixedRef(row.saved?.filesModelVersion) && version !== row.saved?.filesModelVersion);
  const filesCurrent = unchanged || boughtPictureKept || (!!shapeHash && shapeHash === row.saved?.geometryHash);
  const toExport = [
    ...(!(filesCurrent && row.saved?.avatarID) ? (["thumbnail"] as const) : []),
    // An STL made before the millimetre fix (no "mm" marker) is made again (stlUnits.ts).
    ...(wantStl && !(filesCurrent && row.saved?.stlLink && !isOldStl(row.saved)) ? (["stl"] as const) : []),
    ...(wantParasolid && !(filesCurrent && row.saved?.parasolidLink) ? (["parasolid"] as const) : []),
  ];
  // Size for the website. Sent only when known: a failed read never blanks a saved one.
  // Read from Onshape only when there's no size, or the saved one is from an older model.
  let size = standard || isSavedSizeStale(row, version) ? "" : row.size || "";
  const readSize = !standard && !size && needsSize(row);
  // The shape fingerprint (the server bumps the revision when it changes): the
  // saved one while the Part Studio's model is unchanged, else read again.
  // Bought parts have none; a failed read leaves it out (never blanks it).
  let geometryHash = standard ? "" : unchanged ? row.saved?.geometryHash || "" : shapeHash;
  const readShape = !standard && !geometryHash && !shapeRead;
  // Each file is two steps (its export and its upload), then the size and the shape.
  progress.plan?.(toExport.length * 2 + (readSize ? 1 : 0) + (readShape ? 1 : 0));

  let files = { avatarID: null as string | null, stlLink: null as string | null, parasolidLink: null as string | null };
  let exportFailed = false;
  if (toExport.length > 0) {
    checkStop(ctx);
    progress.step(tPublish("stepExporting", { list: toExport.map((k) => (k === "stl" ? "STL" : k === "parasolid" ? "Parasolid" : tPublish("thumbnailWord"))).join(", ") }));
    const result = await syncPartFilesToDrive(key, row.entityID, row.name, {
      configuration: row.configuration,
      only: [...toExport],
      staging: ctx.staging,
      onStepDone: () => progress.stepDone?.(),
    });
    // A file that couldn't be made doesn't stop the publish: the part is saved
    // without it, and the next publish tries again (see filesModelVersion).
    ctx.problems.push(...result.failures);
    exportFailed = result.failures.length > 0;
    files = result;
    for (const id of [files.avatarID, files.stlLink, files.parasolidLink]) if (id) uploaded.push(id);
  }
  // Unticked (or Standard Content): the saved file is deleted.
  if (!wantStl && row.saved?.stlLink) toDelete.push(row.saved.stlLink);
  if (!wantParasolid && row.saved?.parasolidLink) toDelete.push(row.saved.parasolidLink);
  const saved: NonNullable<AssemblyBomRow["saved"]> = {
    avatarID: replaceFile(row.saved?.avatarID, files.avatarID, toDelete),
    stlLink: wantStl ? replaceFile(row.saved?.stlLink, files.stlLink, toDelete) : "",
    // "mm" for an STL exported now; a kept one keeps its marker (none: metres, before the fix).
    stlUnits: wantStl ? (files.stlLink ? STL_UNITS : row.saved?.stlUnits) : undefined,
    parasolidLink: wantParasolid ? replaceFile(row.saved?.parasolidLink, files.parasolidLink, toDelete) : "",
    // After a failed export the saved files may be stale: no version, so
    // the next publish exports again.
    filesModelVersion: exportFailed ? undefined : version ?? (boughtPictureKept ? row.saved?.filesModelVersion : undefined),
  };
  if (readSize) {
    checkStop(ctx);
    progress.step(tPublish("stepSize"));
    size = await readPartSize(row).catch(() => "");
    progress.stepDone?.();
  }
  if (readShape) {
    checkStop(ctx);
    progress.step(tPublish("stepShape"));
    geometryHash = await readGeometryHash(row, ctx.geometryAt).catch(() => "");
    progress.stepDone?.();
  }
  saved.geometryHash = geometryHash || row.saved?.geometryHash;

  return async (commitProgress) => {
    commitProgress.step(tPublish("stepSaveDb"));
    // The record found by catalog number (recordIdOf): its Onshape key moves to this part.
    const savedPart = await upsertPartById(recordIdOf(row), {
      ...(size ? { size } : {}),
      ...(geometryHash ? { geometryHash } : {}),
      id: recordIdOf(row),
      name: row.name,
      catalogNumber: row.catalogNumber,
      material: row.material,
      // From Onshape only: left out when Onshape couldn't give it (the saved one stays).
      ...(row.massUnknown ? {} : { mass: row.mass }),
      price: row.price,
      comments: row.comments,
      engineer,
      avatarID: saved.avatarID,
      stlLink: saved.stlLink,
      stlUnits: stlUnitsToSend(saved),
      parasolidLink: saved.parasolidLink,
      onshapeURL: standard ? "" : ctx.onshapeUrlOf(key),
      onshapeID: {
        ...key,
        partID: row.entityID,
        // Which size it is: a later lookup by Onshape key matches only this one (acceptsRecord).
        configuration: configurationForServer(row.configuration),
      },
      vendor: row.vendor,
      // Work orders treat these as purchased (no catalog number needed).
      isStandardContent: standard,
      // The server reads partType (#44); the old mark is kept for older readers.
      partType: partTypeOf(row),
      markedStandard: standard && !row.isStandardContent,
      wantStl,
      wantParasolid,
      filesModelVersion: saved.filesModelVersion ?? "",
    });
    ctx.rowUpdates.set(row.id, {
      saved,
      dbUpdatedAt: stampOf(savedPart?.updatedAt),
      exportSTL: saved.stlLink,
      exportParasolid: saved.parasolidLink,
      ...(size ? { size, sizeVersion: undefined } : {}),
      ...(standard ? { onshapeURL: "", engineer } : {}),
      // The server's revision after this save (bumped if the part's shape changed).
      revision: revisionLabel(savedPart, hasNoRevision(row)),
    });
  };
}

/**
 * Phase 1 for one sub-assembly or part: its files staged, its size and shape
 * read. Nothing is saved; the returned commit does that (phase 2), writing
 * its edits to Onshape first.
 */
export async function prepareRow(row: AssemblyBomRow, progress: PublishStep, ctx: PublishRowContext): Promise<PreparedRow> {
  checkStop(ctx);
  const key = keyOf(row);
  const engineer = engineerToSave(row, ctx);
  const toDelete: string[] = [];
  const uploaded: string[] = [];
  const save =
    row.isAssembly && isBoughtRow(row)
      ? await prepareStandardAssembly(row, key, engineer, toDelete, uploaded, progress, ctx)
      : row.isAssembly
        ? await prepareAssembly(row, key, engineer, toDelete, uploaded, progress, ctx)
        : await preparePart(row, key, engineer, toDelete, uploaded, progress, ctx);
  return {
    row,
    toDelete,
    uploaded,
    commit: async (commitProgress) => {
      await writeEditsToOnshape(row, key, commitProgress, ctx);
      await save(commitProgress);
    },
  };
}
