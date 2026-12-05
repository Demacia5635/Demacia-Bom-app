/**
 * Stoppable publish: the extension uploads a publish's new files into a
 * staging folder ("<type folder>/_staging/<publishId>", one per type folder
 * it uses) and saves no record until every upload is done. Then:
 * - ABORT (DELETE /drive/staging/:publishId): the staged files go to Drive's
 *   trash; any that a part or BOM uses (shouldn't happen) are moved out
 *   first, since trashing a folder trashes what's inside.
 * - FINISH (POST /drive/staging/:publishId/finish), after the records are
 *   saved: every staged file moves to its type folder (a move keeps its ID),
 *   and the empty staging folder goes. The after-publish sort then puts them
 *   into assembly folders as usual.
 * - SWEEP: staging folders older than 6 hours (a closed or crashed panel)
 *   are cleared like an abort; at startup and every hour.
 * All three are idempotent.
 */
import Bom from "../../models/Bom";
import Part from "../../models/Part";
import { google as googleConfig } from "../../config";
import { drive } from "./driveClient";
import { FILE_FIELDS } from "./driveFolderPlan";
import { forgetFile } from "./imageCache";
import { writeAudit } from "../records/audit";
import { recordEvent, whoOf } from "../records/events";

/** The extension's publish ID: a lowercase UUID. */
export const PUBLISH_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/** The folder inside each type folder that holds the staging folders. */
export const STAGING_FOLDER = "_staging";
/** A staging folder older than this is abandoned. */
export const SWEEP_AGE_MS = 6 * 60 * 60 * 1000;
const SWEEP_EVERY_MS = 60 * 60 * 1000;
/** Drive requests at once while moving or trashing a publish's files. */
const PARALLEL = 4;

const typeFolders = () =>
    [googleConfig.imageFolderId, googleConfig.stlFolderId, googleConfig.parasolidFolderId].filter((id): id is string => !!id);

/** "type|publishId" -> its staging folder (so parallel uploads make it once). */
const stagingFolders = new Map<string, Promise<string>>();
/** type folder -> its _staging folder. */
const stagingRoots = new Map<string, Promise<string>>();

async function stagingRoot(typeFolderId: string, create: boolean): Promise<string | null> {
    const known = stagingRoots.get(typeFolderId);
    if (known) return known.catch(() => null);
    const found = (await drive.listChildren(typeFolderId, STAGING_FOLDER))[0]?.id;
    if (found || !create) {
        if (found) stagingRoots.set(typeFolderId, Promise.resolve(found));
        return found ?? null;
    }
    const making = drive.createFolder(STAGING_FOLDER, typeFolderId);
    stagingRoots.set(typeFolderId, making);
    making.catch(() => stagingRoots.delete(typeFolderId));
    return making;
}

/** The staging folder for a publish's upload into a type folder, made on first use. */
export function stagingFolderFor(typeFolderId: string, publishId: string): Promise<string> {
    const key = `${typeFolderId}|${publishId}`;
    let folder = stagingFolders.get(key);
    if (!folder) {
        folder = (async () => {
            const root = (await stagingRoot(typeFolderId, true))!;
            return (await drive.listChildren(root, publishId))[0]?.id ?? (await drive.createFolder(publishId, root));
        })();
        stagingFolders.set(key, folder);
        folder.catch(() => stagingFolders.delete(key));
    }
    return folder;
}

interface StagingFolder { id: string; typeFolderId: string; publishId: string; createdTime?: string }

/** A publish's staging folders, in every type folder (several if Drive made duplicates). */
async function foldersOf(publishId: string): Promise<StagingFolder[]> {
    const found: StagingFolder[] = [];
    for (const typeFolderId of typeFolders()) {
        const root = await stagingRoot(typeFolderId, false);
        if (!root) continue;
        for (const f of await drive.listChildren(root, publishId)) found.push({ id: f.id, typeFolderId, publishId, createdTime: f.createdTime });
    }
    return found;
}

/** Every Drive file ID a part or BOM points at, read now. */
async function usedFileIDs(): Promise<Set<string>> {
    const fields = Object.fromEntries(FILE_FIELDS.map((f) => [f, 1]));
    const [parts, boms] = await Promise.all([Part.find({}, fields).lean<Record<string, any>[]>(), Bom.find({}, fields).lean<Record<string, any>[]>()]);
    const used = new Set<string>();
    for (const record of [...parts, ...boms]) {
        for (const field of FILE_FIELDS) if (typeof record[field] === "string" && record[field].trim()) used.add(record[field].trim());
    }
    return used;
}

/** Runs `work` on every item, PARALLEL at a time. */
async function eachLimited<T>(items: T[], work: (item: T) => Promise<void>): Promise<void> {
    const queue = [...items];
    await Promise.all(Array.from({ length: Math.min(PARALLEL, queue.length) }, async () => {
        while (queue.length) await work(queue.shift()!);
    }));
}

export interface ClearResult { moved: number; trashed: number; kept: number; failed: number; folders: number }

/**
 * Empties staging folders: "finish" moves every file to its type folder;
 * "abort" trashes the files no record uses and moves out the rest. Then each
 * folder goes to the trash, unless something couldn't be handled (it stays
 * for the next sweep).
 */
async function clearFolders(folders: StagingFolder[], mode: "finish" | "abort"): Promise<ClearResult> {
    const result: ClearResult = { moved: 0, trashed: 0, kept: 0, failed: 0, folders: 0 };
    if (!folders.length) return result;
    const used = mode === "abort" ? await usedFileIDs() : null;
    for (const folder of folders) {
        stagingFolders.delete(`${folder.typeFolderId}|${folder.publishId}`);
        const files = await drive.listChildren(folder.id);
        let failed = 0;
        await eachLimited(files, async (file) => {
            try {
                if (used && !used.has(file.id)) {
                    await drive.trashNow(file.id);
                    forgetFile(file.id);
                    result.trashed++;
                } else {
                    await drive.moveFileNow(file.id, folder.typeFolderId, folder.id);
                    if (used) result.kept++;
                    else result.moved++;
                }
            } catch (err: any) {
                failed++;
                console.error(`[publish staging] couldn't ${mode} Drive file ${file.id} in staging folder ${folder.publishId}:`, err?.message ?? err);
            }
        });
        result.failed += failed;
        // Something left inside (a failure, or an upload that came in meanwhile): keep the folder.
        if (failed || (await drive.listChildren(folder.id)).length) continue;
        await drive.trashNow(folder.id);
        result.folders++;
    }
    return result;
}

/** POST /drive/staging/:publishId/finish: the staged files move to their type folders. */
export async function finishStaging(publishId: string): Promise<ClearResult> {
    return clearFolders(await foldersOf(publishId), "finish");
}

/** DELETE /drive/staging/:publishId: the staged files no record uses go to Drive's trash. */
export async function abortStaging(publishId: string, meta: { who: string; via: string; requestId?: string }): Promise<ClearResult> {
    const result = await clearFolders(await foldersOf(publishId), "abort");
    if (result.trashed || result.kept || result.folders) {
        const summary = `${result.trashed} file(s) to Drive's trash${result.kept ? `, ${result.kept} in use moved out` : ""}`;
        console.log(`[publish abort ${meta.requestId ?? ""}] by ${meta.who || "unknown"}: publish ${publishId} stopped: ${summary}`);
        writeAudit(meta, {
            action: "abort", collection: "driveFile", recordId: publishId, recordName: "Stopped publish",
            changes: [{ field: "staged files", before: `${result.trashed + result.kept} staged`, after: summary }],
        });
        recordEvent({
            kind: "publish.abort", who: meta.who,
            message: `${whoOf(meta.who)} stopped a publish: ${summary}`,
            details: { publishId, ...result },
        });
    }
    return result;
}

/** Abandoned staging folders (older than SWEEP_AGE_MS) are cleared like an abort. */
export async function sweepStaging(now = Date.now()): Promise<ClearResult & { publishes: string[] }> {
    const old: StagingFolder[] = [];
    for (const typeFolderId of typeFolders()) {
        const root = await stagingRoot(typeFolderId, false);
        if (!root) continue;
        for (const f of await drive.listSubfolders(root)) {
            const created = f.createdTime ? new Date(f.createdTime).getTime() : NaN;
            if (Number.isFinite(created) && now - created > SWEEP_AGE_MS) old.push({ id: f.id, typeFolderId, publishId: f.name, createdTime: f.createdTime });
        }
    }
    const result = await clearFolders(old, "abort");
    const publishes = [...new Set(old.map((f) => f.publishId))];
    if (old.length) {
        const summary = `${publishes.length} abandoned publish(es): ${result.trashed} file(s) to Drive's trash, ${result.kept} in use moved out, ${result.folders} folder(s) removed${result.failed ? `, ${result.failed} failed` : ""}`;
        console.log(`[publish sweep] ${summary}; publish IDs: ${publishes.join(", ")}`);
        writeAudit({ who: "", via: "server (staging sweep)" }, {
            action: "sweep", collection: "driveFile", recordName: "Abandoned publishes",
            changes: [{ field: "staged files", before: `${publishes.length} staging folder(s) older than 6 h`, after: summary }],
        });
        recordEvent({ kind: "publish.sweep", message: `The server cleared ${summary}`, details: { publishes, ...result } });
    }
    return { ...result, publishes };
}

let sweeping = false;
async function sweepOnce() {
    if (sweeping || !typeFolders().length) return;
    sweeping = true;
    try {
        await sweepStaging();
    } catch (err: any) {
        console.error("[publish sweep] failed:", err?.message ?? err);
    } finally {
        sweeping = false;
    }
}

/** Sweeps now (after the database is connected) and every hour. */
export function startStagingSweep() {
    void sweepOnce();
    setInterval(() => void sweepOnce(), SWEEP_EVERY_MS).unref();
}
