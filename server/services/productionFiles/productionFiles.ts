/**
 * Work orders' G-code and pictures, and parts' drawings (#40): where they go
 * in Drive, what they're called, and their states (models/ProductionFile.ts).
 *
 * Drive (the user's rule): two roots, GOOGLE_DRIVE_CNC_FOLDER_ID (G-code and
 * pictures, side by side) and GOOGLE_DRIVE_DRAWINGS_FOLDER_ID (drawings), each
 * with the same assembly folder tree as the images (driveFolderPlan.ts: the
 * first assembly that reaches the part; bought kits under "Standard parts"). A file that is
 * current sits in its part's assembly folder; once it's old it moves into
 * that folder's "archive". An obsolete one goes to Drive's trash
 * (recoverable; never deleted for good), only because someone chose
 * Obsolete; its record stays, listed as removed. Every name is built here,
 * never from the client, like the image tree's `<part>-thumbnail.png`:
 * `<Catalog No.>-<gcode | picture | drawing> v<revision> <Up to date | Needs a decision | Old>`,
 * " (n)" when a line has several, and the extension of the sniffed type. A
 * pending file keeps its place, renamed "Needs a decision", until someone decides.
 *
 * States: only the server sets them (refreshPending), the decision route
 * (decide, Publish BOM) and a replace. Follow-up (not done): files stay in the
 * assembly folder they were uploaded to when the tree changes later (a
 * renumbered assembly); the Drive sort doesn't move them yet.
 */
import ProductionFile from "../../models/ProductionFile";
import Part from "../../models/Part";
import Bom from "../../models/Bom";
import WorkOrder from "../../models/WorkOrder";
import { google as googleConfig } from "../../config";
import { drive } from "../drive/driveClient";
import { planFolders } from "../drive/driveFolderPlan";
import { bomLineIDs } from "../../controllers/workOrders/workOrderSummary";
import { cleanText, type ProductionKind } from "../../lib/fileSniff";

type Rec = Record<string, any>;

export type FileState = "current" | "pending" | "old" | "obsolete";
export const DECIDED_STATES = ["current", "old", "obsolete"] as const;
export type DecidedState = (typeof DECIDED_STATES)[number];

/** Drive's word for each state, in the file's name. */
const STATE_NAMES: Record<FileState, string> = { current: "Up to date", pending: "Needs a decision", old: "Old", obsolete: "OBSOLETE!" };
const ARCHIVE_FOLDER = "archive";
/** Parts no assembly reaches (shouldn't happen for a work-order line). */
const UNSORTED_FOLDER = "Unsorted";

export const PRODUCTION_MAX_BYTES = 20 * 1024 * 1024;
/** Files per work-order line (current and pending ones count). */
export const MAX_FILES_PER_LINE = 20;

/** A stored file's kind: an upload's, or a drawing's preview (made by the server only, drawingPreviews.ts). */
export type StoredKind = ProductionKind | "preview";

/** The Drive root a kind of file goes under: drawings (and their previews) apart, G-code and pictures together. */
const rootOf = (kind: StoredKind): string | undefined => (kind === "drawing" || kind === "preview" ? googleConfig.drawingsFolderId : googleConfig.cncFolderId) || undefined;

/** Whether this kind's root is set (else its uploads answer 503 FILES_NOT_CONFIGURED); no kind: either root. */
export const productionConfigured = (kind?: ProductionKind) => (kind ? !!rootOf(kind) : !!(googleConfig.cncFolderId || googleConfig.drawingsFolderId));

/** Each kind's word in its file names: a part's G-code and picture sit next to each other. */
const KIND_NAMES: Record<StoredKind, string> = { gcode: "gcode", picture: "picture", drawing: "drawing", preview: "drawing" };

/** Text safe in a Drive name: the label's cleaning (fileSniff.ts cleanText), slashes as "-", at most 80 characters. */
const nameSafe = (value: unknown) => cleanText(typeof value === "string" ? value : value == null ? "" : String(value), 80).replace(/[/\\]/g, "-");

/** The file's Drive name (and download name) for a state. */
export function driveNameOf(file: Rec, state: FileState): string {
    const number = nameSafe(file.catalogNumber) || "part";
    const revision = Number.isInteger(file.revision) ? file.revision : 1;
    const seq = Number.isInteger(file.seq) && file.seq > 1 ? ` (${file.seq})` : "";
    const kind = KIND_NAMES[file.kind as StoredKind];
    // A preview is named after its drawing, so the two sit together.
    const preview = file.kind === "preview" ? " (preview)" : "";
    return `${number}${kind ? `-${kind}` : ""} v${revision} ${STATE_NAMES[state]}${seq}${preview}.${file.ext}`;
}

// ---- Folders ----

/**
 * path -> Drive folder id, for this server's run (folders are found by name
 * once). A hit older than FOLDER_CHECK_MS is checked with Drive first: one
 * that was trashed or deleted is dropped and found or made again.
 */
const folderCache = new Map<string, { id: string; at: number }>();
const FOLDER_CHECK_MS = 10 * 60_000;

/** Whether Drive still has this folder, not in its trash. */
async function folderAlive(id: string): Promise<boolean> {
    const where = await drive.fileLocation(id);
    return !!where && !where.trashed && where.isFolder;
}

async function cachedFolder(key: string, make: () => Promise<string>): Promise<string> {
    const hit = folderCache.get(key);
    if (hit) {
        if (Date.now() - hit.at < FOLDER_CHECK_MS) return hit.id;
        if (await folderAlive(hit.id)) {
            hit.at = Date.now();
            return hit.id;
        }
        folderCache.delete(key);
    }
    const id = await make();
    folderCache.set(key, { id, at: Date.now() });
    return id;
}

/** The folder at this path under a root (each made when missing); cached per root. */
async function folderFor(root: string, path: string[]): Promise<string> {
    let parent = root;
    const walked: string[] = [root];
    for (const raw of path) {
        const name = nameSafe(raw) || "_";
        walked.push(name);
        const key = walked.join("/");
        const above = parent;
        parent = await cachedFolder(key, () => drive.folderNow(name, above));
    }
    return parent;
}

/** The part's assembly folder under this kind's root (made when missing). */
export async function partFolder(partID: string, kind: StoredKind): Promise<string> {
    const root = rootOf(kind);
    if (!root) throw new Error(`No Drive folder is set for ${kind} files`);
    const [boms, part] = await Promise.all([
        Bom.find({}, { id: 1, name: 1, catalogNumber: 1, createdAt: 1, parts: 1, subAssemblies: 1, partType: 1, markedStandard: 1 }).lean<Rec[]>(),
        Part.findOne({ id: partID }, { id: 1, name: 1, partType: 1, isStandardContent: 1, markedStandard: 1 }).lean<Rec>(),
    ]);
    const path = planFolders(boms, part ? [part] : []).paths.get(`part:${partID}`) ?? [UNSORTED_FOLDER];
    return folderFor(root, path);
}

/** The "archive" folder inside an assembly folder (made when missing). */
async function archiveOf(folderId: string): Promise<string> {
    return cachedFolder(`#archive:${folderId}`, () => drive.folderNow(ARCHIVE_FOLDER, folderId));
}

/** The file's assembly folder: the stored one, or found or made again when Drive no longer has it (stored then). */
async function homeFolderOf(file: Rec): Promise<string> {
    if (await folderAlive(file.folderId)) return file.folderId;
    for (const key of [...folderCache.keys()]) if (folderCache.get(key)!.id === file.folderId) folderCache.delete(key);
    const folderId = await partFolder(file.partID, file.kind);
    await ProductionFile.updateOne({ _id: file._id }, { $set: { folderId }, $unset: { archiveFolderId: "" } });
    return folderId;
}

// ---- Drive moves (one at a time, by stored ids) ----

let queue: Promise<unknown> = Promise.resolve();

/**
 * Puts the file where its state says, with its name, in the background. One
 * at a time; each run reads the stored record and Drive and changes only what
 * differs, so running it twice (or two publishes at once) is harmless.
 */
export function queueDriveSync(fileId: string): Promise<void> {
    const run = queue.then(() => syncDrive(fileId)).catch((err) => {
        console.error(`[production files] couldn't move ${fileId} in Drive:`, err?.message ?? err);
    });
    queue = run;
    return run;
}

async function syncDrive(fileId: string): Promise<void> {
    const file = await ProductionFile.findById(fileId).lean<Rec>();
    if (!file) return;
    await syncOne(file);
    if (file.kind === "drawing") await syncPreviewsOf(fileId);
}

/**
 * A drawing's previews follow it: the same state, revision, name parts and
 * folder (so the archive too), and the trash only together with it.
 */
async function syncPreviewsOf(drawingId: string): Promise<void> {
    const drawing = await ProductionFile.findById(drawingId).lean<Rec>();
    if (!drawing) return;
    const previews = await ProductionFile.find({ kind: "preview", previewOf: drawingId, trashedAt: { $exists: false } }).lean<Rec[]>();
    for (const preview of previews) {
        const set: Rec = {
            state: drawing.state, seq: drawing.seq, catalogNumber: drawing.catalogNumber ?? "", folderId: drawing.folderId,
            ...(Number.isInteger(drawing.revision) ? { revision: drawing.revision } : {}),
            ...(drawing.archiveFolderId ? { archiveFolderId: drawing.archiveFolderId } : {}),
            ...(drawing.trashedAt ? obsoleteSet(drawing.trashedBy, drawing.trashedAt) : {}),
        };
        await ProductionFile.updateOne({ _id: preview._id }, { $set: set });
        const fresh = await ProductionFile.findById(preview._id).lean<Rec>();
        if (fresh) await syncOne(fresh);
    }
}

async function syncOne(file: Rec): Promise<void> {
    const fileId = file._id as string;
    const state = file.state as FileState;
    if (state === "obsolete" || file.trashedAt) {
        // The archive keeps only old files: an obsolete one goes to Drive's trash (never deleted for good).
        if (file.trashPending) await trashInDrive(file);
        return;
    }
    const home = await homeFolderOf(file);
    let target = home;
    // A pending file stays where it is (renamed "Needs a decision") until someone decides.
    if (state === "old") {
        target = await archiveOf(home);
        if (file.archiveFolderId !== target) await ProductionFile.updateOne({ _id: fileId }, { $set: { archiveFolderId: target } });
    }
    const name = driveNameOf(file, state);
    const where = await drive.fileLocation(file.driveFileId);
    if (!where || where.trashed) return;
    const move = !where.parents.includes(target);
    if (!move && where.name === name) return;
    await drive.updateFileNow(file.driveFileId, {
        ...(where.name !== name ? { name } : {}),
        ...(move ? { toFolderId: target, fromFolderIds: where.parents } : {}),
    });
    await ProductionFile.updateOne({ _id: fileId }, { $set: { driveName: name } });
}

// ---- Trash (obsolete files) ----

/** Drive empties its trash after this long; the admin can restore until then. */
export const TRASH_KEEP_MS = 30 * 24 * 60 * 60 * 1000;
const RETRY_MS = [60_000, 5 * 60_000, 30 * 60_000];
const retries = new Map<string, number>();

/**
 * The database part of making files obsolete: state, trashedAt, who, and
 * trashPending (Drive is told after, by syncDrive / trashInDrive). Written
 * first, so a download is refused at once whatever happens in Drive.
 */
export function obsoleteSet(who: string | undefined, now = new Date()) {
    return { state: "obsolete", trashedAt: now, trashedBy: who ?? "", trashPending: true };
}

/** Moves the file to Drive's trash (files.update trashed:true; never a permanent delete); retried when Drive fails. */
async function trashInDrive(file: Rec): Promise<void> {
    try {
        await drive.trashNow(file.driveFileId);
    } catch (err: any) {
        const status = Number(err?.response?.status ?? err?.code);
        if (status !== 404) {
            const tries = retries.get(file._id) ?? 0;
            console.error(`[production files] couldn't move ${file._id} to Drive's trash (try ${tries + 1}):`, err?.message ?? err);
            if (tries < RETRY_MS.length) {
                retries.set(file._id, tries + 1);
                setTimeout(() => void queueDriveSync(file._id), RETRY_MS[tries]).unref?.();
            }
            return;
        }
        // Drive no longer has it: nothing left to trash.
    }
    retries.delete(file._id);
    await ProductionFile.updateOne({ _id: file._id }, { $unset: { trashPending: "" } });
}

let lastRetrySweep = 0;
/** Files still waiting to reach Drive's trash (a failure, or a restart): queued again, at most every 10 minutes. */
export function retryPendingTrash(): void {
    if (!productionConfigured() || Date.now() - lastRetrySweep < 10 * 60_000) return;
    lastRetrySweep = Date.now();
    ProductionFile.find({ trashPending: true }, { _id: 1 }).lean<Rec[]>()
        .then((files) => { for (const f of files) void queueDriveSync(f._id); })
        .catch((err) => console.error("[production files] couldn't look for files waiting for the trash:", err?.message ?? err));
}

/** For tests: forget the retry timers' state and the folder cache. */
export function resetTrashRetries(): void {
    retries.clear();
    lastRetrySweep = 0;
    folderCache.clear();
}

/** For tests: make every cached folder due for a check with Drive. */
export function ageFolderCache(): void {
    for (const hit of folderCache.values()) hit.at = 0;
}

// ---- States ----

/** Why the part changed since the file was made, or null. */
function changeOf(file: Rec, part: Rec | undefined, inBom: boolean): string | null {
    if (!part) return "partGone";
    const before = typeof file.geometryHash === "string" && file.geometryHash ? file.geometryHash : "";
    const now = typeof part.geometryHash === "string" && part.geometryHash ? part.geometryHash : "";
    if (before && now && before !== now) return "geometry";
    const revBefore = Number.isInteger(file.revision) ? file.revision : null;
    const revNow = Number.isInteger(part.revision) ? part.revision : null;
    if (revBefore !== revNow) return "revision";
    if (file.inBom !== false && !inBom) return "leftBom";
    return null;
}

/** Whether each part is in each work order's live BOM, and whether any BOM uses each part (drawings). */
async function bomPresence(files: Rec[]) {
    const lines = new Map<string, Set<string> | null>();
    for (const woID of new Set(files.filter((f) => f.workOrderID).map((f) => f.workOrderID as string))) {
        const wo = await WorkOrder.findOne({ id: woID }, { bomID: 1 }).lean<Rec>();
        lines.set(woID, wo?.bomID ? await bomLineIDs(wo.bomID) : null);
    }
    const drawingParts = [...new Set(files.filter((f) => f.kind === "drawing").map((f) => f.partID as string))];
    const used = new Set(drawingParts.length ? (await Bom.find({ "parts.partID": { $in: drawingParts } }, { "parts.partID": 1 }).lean<Rec[]>())
        .flatMap((b) => (b.parts ?? []).map((p: Rec) => p.partID)) : []);
    return (file: Rec) => {
        if (file.kind === "drawing") return used.has(file.partID);
        const woLines = lines.get(file.workOrderID);
        // A BOM that can't be walked (missing, a cycle): not counted as "left".
        return woLines === null || woLines === undefined || woLines.size === 0 || woLines.has(file.partID);
    };
}

/**
 * Marks the current files of these parts "pending" when the part changed
 * since they were made. Never picks old or obsolete (the user decides in
 * Publish BOM). Returns how many became pending.
 */
export async function refreshPending(partIDs: string[]): Promise<number> {
    if (!partIDs.length) return 0;
    // Previews follow their drawing; they never become pending by themselves.
    const files = await ProductionFile.find({ partID: { $in: partIDs }, state: "current", trashedAt: { $exists: false }, kind: { $ne: "preview" } }).lean<Rec[]>();
    if (!files.length) return 0;
    const parts = new Map((await Part.find({ id: { $in: [...new Set(files.map((f) => f.partID))] } }, { id: 1, revision: 1, geometryHash: 1 }).lean<Rec[]>())
        .map((p) => [p.id, p]));
    const inBom = await bomPresence(files);
    let changed = 0;
    for (const file of files) {
        const reason = changeOf(file, parts.get(file.partID), inBom(file));
        if (!reason) continue;
        const r = await ProductionFile.updateOne({ _id: file._id, state: "current" }, { $set: { state: "pending", pendingReason: reason, pendingSince: new Date() } });
        changed += r.modifiedCount ?? 0;
        if (r.modifiedCount) void queueDriveSync(file._id);
    }
    return changed;
}

/** Puts these files (current ones only) into "pending" for this reason, e.g. a newer drawing was saved. */
export async function markPendingFor(files: Rec[], reason: string): Promise<void> {
    for (const file of files) {
        const r = await ProductionFile.updateOne({ _id: file._id, state: "current" }, { $set: { state: "pending", pendingReason: reason, pendingSince: new Date() } });
        if (r.modifiedCount) void queueDriveSync(file._id);
    }
}

/** refreshPending in the background, after a save (never fails or delays it). */
export function refreshPendingLater(partIDs: string[]): void {
    if (!partIDs.length || !productionConfigured()) return;
    refreshPending([...new Set(partIDs)]).catch((err) => console.error("[production files] couldn't check for changed parts:", err?.message ?? err));
}

/**
 * Applies a Publish BOM decision to a part's pending files: "current" takes
 * the part as it is now (so it isn't flagged again for the same change),
 * "old" / "obsolete" archive them. Returns the files changed.
 */
export async function decidePending(partID: string, state: DecidedState, who: string | undefined, only: (file: Rec) => boolean = () => true): Promise<Rec[]> {
    const files = (await ProductionFile.find({ partID, state: "pending", trashedAt: { $exists: false }, kind: { $ne: "preview" } }).lean<Rec[]>()).filter(only);
    if (!files.length) return [];
    const part = await Part.findOne({ id: partID }, { revision: 1, geometryHash: 1, catalogNumber: 1 }).lean<Rec>();
    const inBom = await bomPresence(files);
    const now = new Date();
    const changed: Rec[] = [];
    for (const file of files) {
        // Drawings are never obsolete (the user's rule: they're updated later): Obsolete makes a drawing Old.
        const fileState: DecidedState = state === "obsolete" && file.kind === "drawing" ? "old" : state;
        const set: Rec = { state: fileState, decidedBy: who ?? "", decidedAt: now, ...(fileState === "obsolete" ? obsoleteSet(who, now) : {}) };
        if (state === "current") {
            Object.assign(set, {
                inBom: inBom(file),
                ...(Number.isInteger(part?.revision) ? { revision: part!.revision } : {}),
                ...(typeof part?.geometryHash === "string" && part.geometryHash ? { geometryHash: part.geometryHash } : {}),
            });
        }
        const r = await ProductionFile.findOneAndUpdate({ _id: file._id, state: "pending" }, { $set: set, $unset: { pendingReason: "", pendingSince: "" } }, { returnDocument: "after" }).lean<Rec>();
        if (!r) continue;
        changed.push(r);
        void queueDriveSync(r._id);
    }
    return changed;
}

/** What clients see of a file: no Drive ids or folders. A drawing's preview shows only as its previewId. */
export function publicFile(file: Rec, previewId?: string) {
    const o = file.onshape;
    return {
        id: file._id,
        kind: file.kind,
        partID: file.partID,
        ...(file.workOrderID ? { workOrderID: file.workOrderID } : {}),
        label: file.label ?? "",
        // From the state now (Drive is renamed a moment later).
        name: file.driveName ? driveNameOf(file, file.state) : "",
        /** The number in its Drive name (" (n)" from 2): a line's G-code and picture with the same seq pair up. */
        seq: Number.isInteger(file.seq) && file.seq > 0 ? file.seq : 1,
        mimeType: file.mimeType,
        size: file.size,
        catalogNumber: file.catalogNumber ?? "",
        ...(Number.isInteger(file.revision) ? { revision: file.revision } : {}),
        state: file.state,
        ...(file.pendingReason ? { pendingReason: file.pendingReason } : {}),
        ...(file.replacedBy ? { replacedBy: file.replacedBy } : {}),
        ...(previewId ? { previewId } : {}),
        ...(file.trashedAt ? {
            trashedAt: file.trashedAt,
            trashedBy: file.trashedBy ?? "",
            /** Drive empties its trash then; the admin can restore until this date. */
            restoreUntil: new Date(new Date(file.trashedAt).getTime() + TRASH_KEEP_MS),
        } : {}),
        uploadedBy: file.uploadedBy ?? "",
        createdAt: file.createdAt,
        ...(file.decidedBy !== undefined && file.decidedAt ? { decidedBy: file.decidedBy, decidedAt: file.decidedAt } : {}),
        ...(o ? {
            onshape: { documentID: o.documentID, wvmType: o.wvmType, wvmID: o.wvmID, elementID: o.elementID, microversion: o.microversion },
            onshapeURL: `https://cad.onshape.com/documents/${o.documentID}/${o.wvmType}/${o.wvmID}/e/${o.elementID}`,
        } : {}),
    };
}
