/**
 * Publish BOM: writes the tree on screen to the database, replacing what is
 * saved there. Every assembly and part is written in full with a fresh
 * thumbnail, STL and Parasolid; the Drive files they replace are deleted.
 * Cells edited in the table are written to Onshape first, so Onshape stays
 * the source. Items are saved bottom-up (parts, then sub-assemblies deepest
 * first, then the top assembly), and an assembly is skipped when something
 * inside it wasn't saved, so no record links to one that doesn't exist.
 * It does not reload from Onshape: the table is updated in place.
 *
 * Moved out of BomPage.tsx unchanged: the page hands it its refs and setters.
 */
import type { Dispatch, MutableRefObject, SetStateAction } from "react";
import type { BomModel } from "../../../../shared/util/misc/models";
import {
  abortStaging,
  finishStaging,
  getBomsByIds,
  getPartsByIds,
  newPublishId,
  syncBomThumbnailToDrive,
  updateOnshapeBomMetadata,
  upsertBomById,
  type OnshapeKey,
} from "../api/bomApi";
import type { OnshapeBomTable } from "../load/onshapeBom";
import { topNumberToWrite } from "./topNumber";
import type { PublishBomFormValues, PublishProgress } from "../components/dialogs/PublishBomModel";
import { documentMicroversionReader } from "../load/geometryHash";
import { computeModelVersions, type ModelVersions } from "../load/modelVersions";
import { rootBomSummary, type LoadedTree } from "../load/onshapeSession";
import { createLimiter } from "../load/requestPool";
import { treeCacheKey, writeTreeCache } from "../load/treeCache";
import { REFRESH_CONCURRENCY } from "../load/treeLoader";
import type AssemblyBomRow from "../models/assemblyBomRow";
import { bomIdOf, buildOnshapeElementURL, recordId, recordIdOf } from "../models/onshapeKeys";
import { editableValues, stampOf, withoutBoughtInsides } from "../rows/rowRules";
import { errorCodeOf, reportOperation } from "../../telemetry/telemetry";
import { describePublishError, lowerFirst } from "./publishErrors";
import { createPublishFill, estimateSecondsLeft } from "./publishFill";
import { notifyPublishEnded } from "./publishNotify";
import { childrenByParent, distinctRows, linkArrays, publishPhases, ROOT_PARENT } from "./publishPlan";
import {
  deleteReplaced,
  isPublishStopped,
  prepareRow,
  PUBLISH_CONCURRENCY,
  replaceFile,
  type PreparedRow,
  type PublishRowContext,
} from "./publishTree";
import { tPublish } from "../../i18n/texts/publish";
import { counted } from "../../i18n/texts";
import { isBoughtRow } from "../rows/partType";
import { clearCardDraft } from "../rows/cardDrafts";
import { exportChangedDrawings, type DrawingsApi, type DrawingSources } from "./drawings";
import type { PendingPartFiles, WoFilesApi } from "./woFiles";
import { tWoFiles } from "../../i18n/texts/woFiles";

type Setter<T> = Dispatch<SetStateAction<T>>;

/** What a publish reads and updates on the page. */
interface PublishRun {
  /** The tree on screen (read at the start; updated as items are saved). */
  currentTreeRef: MutableRefObject<LoadedTree>;
  /** When the tree on screen was loaded from Onshape (kept in the saved copy). */
  treeSavedAtRef: MutableRefObject<number>;
  /** "Stop publishing" was confirmed. */
  publishStopRef: MutableRefObject<boolean>;
  rootKey: OnshapeKey | null;
  /** The Onshape host this tab is on. */
  server: string | null;
  client: { showMessageBubble(message: string): void };
  restartChangeWatch: () => void;
  clearHistory: () => void;
  setPublishing: Setter<boolean>;
  setPublishError: Setter<string | null>;
  setPublishPhase: Setter<"upload" | "save" | null>;
  setPublishProgress: Setter<PublishProgress | null>;
  setPublishOpen: Setter<boolean>;
  setConfirmStop: Setter<boolean>;
  setRows: Setter<AssemblyBomRow[]>;
  setRootBomDB: Setter<BomModel | null>;
  setRootIsPublished: Setter<boolean>;
  /** The top assembly as Onshape has it: its number once Publish wrote it there. */
  setRootOnshapeBom?: Setter<OnshapeBomTable | null>;
  /**
   * Work-order files (#40): Serv's routes, or null (then the step is
   * skipped). `askFileStates` shows the required step for this BOM (its
   * record ID scopes the answers) and resolves once they're saved.
   */
  woFiles?: WoFilesApi | null;
  askFileStates?: (pending: PendingPartFiles[], bomID: string) => Promise<void>;
  /** Drawings (#40): Serv's routes and Onshape's export, or null while either is missing. */
  drawings?: { api: DrawingsApi; sources: DrawingSources } | null;
}

/** true = published; null = stopped or failed (the operation is marked failed); undefined = nothing to publish. */
export async function runPublish(values: PublishBomFormValues, run: PublishRun): Promise<true | null | undefined> {
  const {
    currentTreeRef,
    treeSavedAtRef,
    publishStopRef,
    rootKey,
    server,
    client,
    restartChangeWatch,
    clearHistory,
    setPublishing,
    setPublishError,
    setPublishPhase,
    setPublishProgress,
    setPublishOpen,
    setConfirmStop,
    setRows,
    setRootBomDB,
    setRootIsPublished,
  } = run;
    const { rows: allRows, rootBomDB, rootOnshapeBom } = currentTreeRef.current;
    // A bought sub-assembly is one item: its insides (shown under it) aren't saved.
    const rows = withoutBoughtInsides(allRows);
    if (!rootKey || !rootOnshapeBom) return;
    setPublishing(true);
    setPublishError(null);

    const rootID = rootBomDB?.id || recordId(rootKey, bomIdOf(rootOnshapeBom, rootKey));

    const rootRowId = ROOT_PARENT;
    // This publish's staging folder on Drive (its new files wait there until everything is saved).
    const staging = newPublishId();
    publishStopRef.current = false;
    setPublishPhase("upload");

    // Every use of every item, by parent: links come from all uses, each with its own quantity.
    const childrenByParentRowId = childrenByParent(rows);
    const buildLinkArrays = (parentRowId: string) => linkArrays(childrenByParentRowId.get(parentRowId) ?? []);

    // The top assembly, each distinct sub-assembly and each distinct part is
    // one item: one used in several places is saved once.
    const rowsToPublish = distinctRows(rows);
    const total = 1 + rowsToPublish.length;

    // Progress: items done (per phase), and what each item being worked on is doing.
    const startedAt = Date.now();
    let done = 0;
    let nextTrackId = 0;
    const active = new Map<number, { name: string; step: string }>();
    // The bar: one fill for the whole publish, with partial credit per step (publishFill.ts).
    // Keyed by row ID; the top assembly by ROOT_PARENT (no row has that ID).
    const fill = createPublishFill(total);
    const ROOT_FILL = ROOT_PARENT;
    // Every item's save is a step; the top assembly also checks models and newer publishes.
    for (const r of rowsToPublish) fill.plan(r.id, 1);
    fill.plan(ROOT_FILL, 3);
    // Problems don't stop the publish; they're reported at the end.
    const problems: string[] = [];
    const report = () => {
      const fraction = fill.fraction();
      setPublishProgress({
        done,
        total,
        fill: fraction,
        active: Array.from(active.values()),
        failed: problems.length,
        secondsLeft: estimateSecondsLeft(startedAt, fraction),
      });
    };
    /** Progress of one item in this phase; `fillId` is its key in the bar's fill. */
    const track = (name: string, step: string, fillId: string) => {
      const id = nextTrackId++;
      active.set(id, { name, step });
      report();
      return {
        step: (next: string) => {
          active.set(id, { name, step: next });
          report();
        },
        /** The step it is on, for saying where a failure happened. */
        current: () => active.get(id)?.step ?? "",
        plan: (steps: number) => {
          fill.plan(fillId, steps);
          report();
        },
        stepDone: () => {
          fill.stepDone(fillId);
          report();
        },
        /** Done with it in this phase; `itemDone`: nothing more will happen to it (it fills its share of the bar). */
        finish: (itemDone: boolean) => {
          active.delete(id);
          done += 1;
          if (itemDone) fill.finish(fillId);
          report();
        },
      };
    };

    // The Onshape host this tab is on (enterprise users aren't on cad.onshape.com).
    const onshapeUrlOf = (k: OnshapeKey) => buildOnshapeElementURL(server, k);

    try {
      const rootTrack = track(values.name, tPublish("stepModels"), ROOT_FILL);
      // Current model versions: files made from an unchanged model are kept,
      // not exported again (one request per document). Unknown -> export.
      const versions = await computeModelVersions(rows, createLimiter(REFRESH_CONCURRENCY)).catch(
        (): ModelVersions => ({ byRow: new Map(), tree: null })
      );
      rootTrack.stepDone();

      // Someone else may have published these items since this copy was loaded
      // (e.g. it's a saved copy from days ago). Publishing it would overwrite
      // their data and delete Drive files their records now use, so stop and
      // say which items changed. Checked before uploading and again right
      // before saving (uploading can take minutes).
      const assemblyIds = [rootID, ...rowsToPublish.filter((r) => r.isAssembly).map((r) => r.id)];
      const partIds = rowsToPublish.filter((r) => !r.isAssembly).map(recordIdOf);
      const newerPublishes = async (): Promise<string[]> => {
        const [freshBoms, freshParts] = await Promise.all([getBomsByIds(assemblyIds), getPartsByIds(partIds)]);
        const freshBomStamp = new Map(freshBoms.map((b) => [b.id, stampOf(b.updatedAt)]));
        const freshPartStamp = new Map(freshParts.map((p) => [p.id, stampOf(p.updatedAt)]));
        /** Changed since loaded: saved by someone else, or newly saved when it wasn't. (Deleted doesn't count.) */
        const changedSince = (fresh: string | undefined, loaded: string | undefined) => !!fresh && fresh !== (loaded || "");
        return [
          ...(changedSince(freshBomStamp.get(rootID), stampOf(rootBomDB?.updatedAt)) ? [values.name] : []),
          ...rowsToPublish
            .filter((r) => changedSince(r.isAssembly ? freshBomStamp.get(r.id) : freshPartStamp.get(recordIdOf(r)), r.dbUpdatedAt))
            .map((r) => r.name),
        ];
      };
      const stopForNewer = (newer: string[]) => {
        const names = newer.slice(0, 3).map((n) => `"${n}"`).join(", ");
        const more = newer.length > 3 ? tPublish("andMore", { n: newer.length - 3 }) : "";
        const message = tPublish("newerMany", { names, more });
        // Shown inside the dialog, which stays open.
        setPublishError(message);
        client.showMessageBubble(message);
        notifyPublishEnded(startedAt, tPublish("endedStopped", { name: values.name }), message);
        reportOperation({ failed: true, errorCode: "NEWER_PUBLISHED", error: message, items: total });
        return null; // marks the operation failed on /tele
      };
      rootTrack.step(tPublish("stepNewerMany"));
      const newerAtStart = await newerPublishes();
      rootTrack.stepDone();
      if (newerAtStart.length > 0) return stopForNewer(newerAtStart);

      // What changed per row, applied to the table at the end.
      const rowUpdates = new Map<string, Partial<AssemblyBomRow>>();
      // Rows whose edits could not be written to Onshape stay marked.
      const unsavedEdits = new Set<string>();

      const publishCtx: PublishRowContext = {
        rows,
        versions,
        defaultEngineer: values.defaultEngineer,
        onshapeUrlOf,
        linksOf: buildLinkArrays,
        problems,
        unsavedEdits,
        rowUpdates,
        geometryAt: documentMicroversionReader(),
        staging,
        stopped: () => publishStopRef.current,
      };

      // ---- Phase 1: prepare every item (files staged, sizes and shapes read). Nothing saved. ----
      const prepared = new Map<string, PreparedRow>();
      /** Items that couldn't be prepared: not saved (nor the assemblies above them); the rest is. */
      const prepareFailures: { row: AssemblyBomRow; reason: string }[] = [];
      let stopped = false;
      {
        const queue = [...rowsToPublish];
        await Promise.all(
          Array.from({ length: Math.min(PUBLISH_CONCURRENCY, queue.length) }, async () => {
            for (let row = queue.shift(); row; row = queue.shift()) {
              if (publishStopRef.current) {
                stopped = true;
                return;
              }
              const progress = track(row.name, tPublish("stepStarting"), row.id);
              // Prepared: its save is still to come. Failed: it won't be saved (done with it).
              let itemDone = true;
              try {
                prepared.set(row.id, await prepareRow(row, progress, publishCtx));
                itemDone = false;
              } catch (err: any) {
                if (isPublishStopped(err)) stopped = true;
                else prepareFailures.push({ row, reason: tPublish("itemFailed", { name: String(row.name ?? ""), step: lowerFirst(progress.current()), error: describePublishError(err, "Publish BOM", String(row.catalogNumber || row.name || "")) }) });
              } finally {
                progress.finish(itemDone);
              }
            }
          })
        );
      }
      // The top assembly's picture, staged too.
      const isUpdate = Boolean(rootBomDB);
      const rootUnchanged = !!versions.tree && rootBomDB?.filesModelVersion === versions.tree && !!rootBomDB?.avatarID;
      let rootAvatar: string | null = null;
      if (!stopped && !publishStopRef.current && !rootUnchanged) {
        rootTrack.plan(1);
        rootTrack.step(tPublish("stepThumbnail"));
        rootAvatar = await syncBomThumbnailToDrive(rootKey, values.name, staging);
        rootTrack.stepDone();
        if (!rootAvatar) problems.push(tPublish("thumbnailOf", { name: values.name }));
      }
      if (publishStopRef.current) stopped = true;

      // Stopped: nothing was saved; the staged files go.
      if (stopped) {
        rootTrack.finish(false);
        const aborted = await abortStaging(staging).catch(() => null);
        const deleted = aborted ? counted(tPublish, aborted.trashed, "filesDeletedOne", "filesDeletedMany") : tPublish("filesDeletedLater");
        const message = tPublish("stoppedNothingSaved", { deleted });
        client.showMessageBubble(message);
        notifyPublishEnded(startedAt, tPublish("endedStopped", { name: values.name }), message);
        reportOperation({ failed: true, errorCode: "STOPPED", error: message, items: total });
        setPublishOpen(false);
        return null; // marks the operation failed on /tele
      }

      // ---- Phase 2: save. Short, and can't be stopped any more. ----
      setPublishPhase("save");
      done = 0;
      report();
      rootTrack.step(tPublish("stepNewerMany"));
      const newerBeforeSave = await newerPublishes();
      if (newerBeforeSave.length > 0) {
        await abortStaging(staging).catch(() => null);
        return stopForNewer(newerBeforeSave);
      }

      // The top assembly is saved last, once everything it links to is (see below).
      rootTrack.step(tPublish("stepWaiting"));

      // Children are saved before their parents, so a saved assembly never links
      // to a record that doesn't exist. An assembly with a child that wasn't
      // saved isn't saved either (its old record, if any, stays as it was):
      // saving it without that link would misstate what's in it.
      const published = new Set<string>();
      /** Items not saved this time: failed, or skipped because something inside failed. */
      const notSaved = new Set<string>();
      /** Why each of those wasn't saved (`problems` also has non-fatal ones). */
      const saveFailures: string[] = [];
      const failSave = (row: AssemblyBomRow, reason: string) => {
        notSaved.add(row.id);
        saveFailures.push(reason);
        problems.push(reason);
      };
      const blockedBy = (parentRowId: string) =>
        (childrenByParentRowId.get(parentRowId) ?? []).filter((c) => notSaved.has(c.id));
      for (const { row, reason } of prepareFailures) failSave(row, reason);

      /** Saves `items` up to PUBLISH_CONCURRENCY at once. One failing doesn't stop the others. */
      const commitAll = async (items: AssemblyBomRow[]) => {
        const queue = [...items];
        await Promise.all(
          Array.from({ length: Math.min(PUBLISH_CONCURRENCY, queue.length) }, async () => {
            for (let row = queue.shift(); row; row = queue.shift()) {
              if (notSaved.has(row.id)) continue; // couldn't be prepared (already reported)
              const progress = track(row.name, "Saving", row.id);
              try {
                const blocked = row.isAssembly && !isBoughtRow(row) ? blockedBy(row.id) : [];
                if (blocked.length > 0) {
                  failSave(row, tPublish("blockedInside", { name: String(row.name ?? ""), inner: String(blocked[0].name ?? "") }));
                  continue;
                }
                await prepared.get(row.id)!.commit(progress);
                published.add(row.id);
              } catch (err: any) {
                failSave(row, tPublish("itemFailed", { name: String(row.name ?? ""), step: lowerFirst(progress.current()), error: describePublishError(err, "Publish BOM", String(row.catalogNumber || row.name || "")) }));
              } finally {
                progress.finish(true);
              }
            }
          })
        );
      };
      // 1. Parts and sub-assemblies marked standard, then 2. the other
      // sub-assemblies, each after everything inside it (publishPlan.ts).
      for (const phase of publishPhases(rows)) await commitAll(phase);

      /**
       * The staged files of items that weren't saved are deleted (no record
       * uses them), then the rest move to their folders (finishStaging moves
       * every staged file), then the files the saved records replaced go.
       */
      const settleStaging = async (extraToDelete: string[]) => {
        const unusedUploads = [...prepared.values()].filter((p) => !published.has(p.row.id)).flatMap((p) => p.uploaded);
        await deleteReplaced(unusedUploads);
        await finishStaging(staging).catch((err) => problems.push(tPublish("movingFiles", { error: describePublishError(err, "Moving files") })));
        await deleteReplaced([...[...prepared.values()].filter((p) => published.has(p.row.id)).flatMap((p) => p.toDelete), ...extraToDelete]);
      };

      // What was published is now saved: update those rows in place (no reload).
      // Rows expanded or collapsed during the publish keep their new state
      // (cell edits are blocked while publishing; expanding isn't).
      const expandedNow = new Map(currentTreeRef.current.rows.map((r) => [r.id, r.isExpanded]));
      const nextRows = allRows.map((snapshot) => {
        const isExpanded = expandedNow.get(snapshot.id) ?? snapshot.isExpanded;
        return isExpanded === snapshot.isExpanded ? snapshot : { ...snapshot, isExpanded };
      }).map((r) =>
        published.has(r.id)
          ? {
              ...r,
              ...(rowUpdates.get(r.id) ?? {}),
              source: "db" as const,
              // The database now holds what's shown. Onshape too, unless writing the
              // edits failed: then the next publish retries them.
              baseline: editableValues(r),
              loaded: unsavedEdits.has(r.id) ? r.loaded : editableValues(r),
              modified: [],
            }
          : r
      );
      // Published: their Part Studio card drafts are saved now (cardDrafts.ts).
      for (const r of nextRows) if (published.has(r.id)) clearCardDraft(r);
      // Kept before the top assembly is saved, so a failure there doesn't lose them.
      setRows(nextRows);
      currentTreeRef.current = { ...currentTreeRef.current, rows: nextRows };
      writeTreeCache(
        treeCacheKey(rootKey),
        { rows: nextRows, rootBomDB, rootBom: rootBomSummary(rootOnshapeBom) },
        treeSavedAtRef.current
      );

      // 3. The top assembly, last.
      const rootBlocked = blockedBy(rootRowId);
      if (rootBlocked.length > 0) {
        if (rootAvatar) await deleteReplaced([rootAvatar]); // its picture isn't used
        await settleStaging([]);
        rootTrack.finish(true);
        // saveFailures is in completion order, so its first entry is a real
        // failure (a skip is always recorded after the failure that caused it).
        const others = problems.length - saveFailures.length;
        const message =
          counted(tPublish, notSaved.size, "rootNotSavedOne", "rootNotSavedMany", { name: values.name, first: saveFailures[0] }) +
          (others > 0 ? counted(tPublish, others, "otherProblemOne", "otherProblemsMany") : "") +
          tPublish("savedItemsKept");
        console.warn("[publish] problems:", problems);
        // Shown inside the dialog, which stays open.
        setPublishError(message);
        client.showMessageBubble(message);
        notifyPublishEnded(startedAt, tPublish("endedStopped", { name: values.name }), message);
        reportOperation({ failed: true, errorCode: "ITEMS_NOT_SAVED", error: message, items: total, problems: problems.length });
        return null; // marks the operation failed on /tele
      }
      rootTrack.step(tPublish(isUpdate ? "stepReplaceAssembly" : "stepSaveAssembly"));
      const rootLinks = buildLinkArrays(rootRowId);
      const rootToDelete: string[] = [];
      const savedRoot = await upsertBomById(rootID, {
        published: true, // the server sets publishedAt (autoRefresh.ts reads it)
        id: rootID,
        name: values.name,
        comments: values.comments,
        catalogNumber: values.catalogNumber,
        // Saved: keep its engineer. New: the dialog's Default engineer.
        engineer: rootBomDB ? rootBomDB.engineer ?? "" : values.defaultEngineer,
        parts: rootLinks.parts,
        subAssemblies: rootLinks.subAssemblies,
        avatarID: replaceFile(rootBomDB?.avatarID, rootAvatar, rootToDelete),
        // A failed render leaves no version, so the next publish tries again.
        filesModelVersion: !rootUnchanged && !rootAvatar ? "" : versions.tree ?? "",
        onshapeID: {
          ...rootKey,
          bomID: bomIdOf(rootOnshapeBom, rootKey),
        },
        onshapeURL: onshapeUrlOf(rootKey),
      });
      // The top assembly's own number goes to Onshape too, as its rows' do (topNumber.ts):
      // once the database has saved it, so a refused save never leaves Onshape ahead of it.
      let rootBomNow = rootOnshapeBom;
      const topNumber = topNumberToWrite(values.catalogNumber, rootKey, rootOnshapeBom.partNumber);
      if (topNumber) {
        rootTrack.step(tPublish("stepWriteOnshape"));
        try {
          await updateOnshapeBomMetadata(rootKey, { "part number": topNumber });
          rootBomNow = { ...rootOnshapeBom, partNumber: topNumber };
        } catch (err) {
          problems.push(tPublish("writeEditsFailed", { name: values.name, error: describePublishError(err, "Writing edits to Onshape", topNumber) }));
        }
      }
      // The new files move to their folders; the files they replaced go.
      rootTrack.step(tPublish("stepTidy"));
      await settleStaging(rootToDelete);

      // Work-order files (#40): the made parts saved in this publish.
      const madeParts = rowsToPublish.filter((r) => !r.isAssembly && !isBoughtRow(r));
      if (run.drawings && madeParts.length > 0) {
        const drawings = await exportChangedDrawings(madeParts, {
          ...run.drawings,
          recordIdOf,
          onStep: () => rootTrack.step(tWoFiles("stepDrawing")),
          failed: (name, error) => tWoFiles("drawingFailed", { name, error }),
        });
        problems.push(...drawings.problems);
        if (drawings.off) console.info("[publish]", tWoFiles(drawings.off === "server" ? "drawingsServerOff" : "drawingsNeedUpdate"));
      }
      // No automatic file states (the user's rule): the publish finishes once
      // every changed part's files have the user's answer.
      if (run.woFiles && run.askFileStates && madeParts.length > 0) {
        rootTrack.step(tWoFiles("stepFiles"));
        let pending: PendingPartFiles[] = [];
        try {
          pending = await run.woFiles.pendingFiles([...new Set(madeParts.map(recordIdOf))], rootID);
        } catch (err) {
          problems.push(tWoFiles("statesCheckFailed", { error: describePublishError(err, "Check work-order files") }));
        }
        if (pending.length > 0) {
          rootTrack.step(tWoFiles("stepAskStates"));
          await run.askFileStates(pending, rootID);
        }
      }
      rootTrack.finish(true);

      setRootBomDB(savedRoot);
      setRootIsPublished(true);
      restartChangeWatch(); // the publish wrote the edits to Onshape: not someone else's change
      clearHistory(); // what's published can't be undone here
      if (rootBomNow !== rootOnshapeBom) run.setRootOnshapeBom?.(rootBomNow);
      currentTreeRef.current = { ...currentTreeRef.current, rootBomDB: savedRoot, rootOnshapeBom: rootBomNow };
      writeTreeCache(
        treeCacheKey(rootKey),
        { rows: nextRows, rootBomDB: savedRoot, rootBom: rootBomSummary(rootBomNow) },
        treeSavedAtRef.current
      );

      client.showMessageBubble(tPublish("publishedToDb", { name: values.name }));
      if (problems.length > 0) {
        console.warn("[publish] problems:", problems);
        client.showMessageBubble(counted(tPublish, problems.length, "notFullySavedOne", "notFullySavedMany", { first: problems[0] }));
      }
      notifyPublishEnded(
        startedAt,
        tPublish("endedPublished", { name: values.name }),
        problems.length > 0 ? counted(tPublish, problems.length, "seePanelOne", "seePanelMany") : tPublish("allSaved")
      );
      reportOperation({ items: total, problems: problems.length });
      setPublishOpen(false);
      return true;
    } catch (err: unknown) {
      // Per-item failures are caught inside; this is the top assembly's own
      // steps, so say which step it was on.
      const at = Array.from(active.values()).find((a) => a.name === values.name);
      const message =
        at
          ? tPublish("publishFailedWhile", { step: lowerFirst(at.step), error: describePublishError(err, "Publish BOM") })
          : tPublish("publishFailed", { error: describePublishError(err, "Publish BOM") });
      console.warn("[publish] failed:", err);
      // Nothing half-staged is left: files a saved record uses move to their
      // folders, the rest go to the trash (the server's abort does both).
      void abortStaging(staging).catch(() => {});
      setPublishError(message);
      client.showMessageBubble(message);
      notifyPublishEnded(startedAt, tPublish("endedFailed", { name: values.name }), message);
      reportOperation({ failed: true, errorCode: errorCodeOf(err), error: message, items: total, problems: problems.length });
      return null; // marks the operation failed on /tele
    } finally {
      setPublishing(false);
      setPublishProgress(null);
      setPublishPhase(null);
      setConfirmStop(false);
    }
}
