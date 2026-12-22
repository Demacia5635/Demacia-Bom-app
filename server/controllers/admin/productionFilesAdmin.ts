/**
 * Admin routes for work-order files and drawings (#40, security review D2).
 *
 * POST /api/admin/production-files/:fileId/trash
 *   Makes the file obsolete and moves it to Drive's trash, like a member's
 *   Obsolete choice (database first, then Drive). It stays listed. Not for
 *   drawings: they're never obsolete (400 DRAWING_CANT_BE_OBSOLETE).
 *   A drawing's preview: 400 PREVIEW_FOLLOWS_DRAWING (it follows its drawing).
 * POST /api/admin/production-files/:fileId/restore { state: "old" | "current" }
 *   Takes a trashed file out of Drive's trash (only before Drive empties it,
 *   30 days after trashedAt: then 410 TRASH_EXPIRED) and gives it that state;
 *   the Drive sort then moves and renames it. A preview: 400 PREVIEW_FOLLOWS_DRAWING.
 * POST /api/admin/production-files/previews
 *   Queues a preview for every current, pending or old drawing without one
 *   (one render at a time; drawings that have one are skipped). Answers at
 *   once: { drawings, withPreview, queued, skipped } (skipped: the queue was
 *   full; run it again later). One audit entry per run, counts only.
 */
import type { NextFunction, Request, Response } from "express";
import ProductionFile from "../../models/ProductionFile";
import { drive } from "../../services/drive/driveClient";
import { FILE_ID } from "../workOrders/workOrderFiles";
import { obsoleteSet, publicFile, queueDriveSync } from "../../services/productionFiles/productionFiles";
import { recordTrash } from "../../services/productionFiles/trashRecords";
import { queueMissingPreviews } from "../../services/productionFiles/preview/drawingPreviews";
import { recordAudit } from "../../services/records/audit";
import { recordEvent, whoOf } from "../../services/records/events";
import { updatedByOf } from "../shared/upsert";
import { fail } from "../shared/fail";

type Rec = Record<string, any>;
const RESTORED_STATES = ["old", "current"] as const;

/** A preview is never acted on directly: it follows its drawing. */
const previewFollows = (res: Response) =>
    fail(res, 400, "PREVIEW_FOLLOWS_DRAWING", "A drawing's preview follows its drawing; it can't be trashed or restored on its own");

/** POST /api/admin/production-files/previews: queues the missing drawing previews; answers at once with counts. */
export async function backfillPreviews(req: Request, res: Response, next: NextFunction) {
    try {
        const counts = await queueMissingPreviews();
        recordAudit(req, res, {
            action: "repair", collection: "system", recordName: "Drawing previews",
            changes: [{ field: "previews", before: null, after: `${counts.queued} queued, ${counts.withPreview} already had one, ${counts.skipped} skipped (queue full), of ${counts.drawings} drawings` }],
        });
        return res.status(202).json(counts);
    } catch (err) {
        return next(err);
    }
}


export async function trashProductionFile(req: Request<{ fileId: string }>, res: Response, next: NextFunction) {
    try {
        const id = req.params.fileId;
        if (!FILE_ID.test(id)) return fail(res, 400, "BAD_FILE_ID", "A file id is required", ["fileId"]);
        const who = updatedByOf(req).updatedBy;
        const file = await ProductionFile.findOneAndUpdate(
            { _id: id, trashedAt: { $exists: false }, kind: { $nin: ["drawing", "preview"] } },
            { $set: { ...obsoleteSet(who), decidedBy: who ?? "", decidedAt: new Date() }, $unset: { pendingReason: "", pendingSince: "" } },
            { returnDocument: "after" },
        ).lean<Rec>();
        if (!file) {
            const drawing = await ProductionFile.exists({ _id: id, kind: "drawing" });
            if (drawing) return fail(res, 400, "DRAWING_CANT_BE_OBSOLETE", "Drawings are never obsolete; a newer drawing makes it Old");
            if (await ProductionFile.exists({ _id: id, kind: "preview" })) return previewFollows(res);
            return fail(res, 404, "FILE_NOT_FOUND", "File not found (or already in the trash)");
        }
        recordTrash(req, res, file, who, "the admin");
        await queueDriveSync(id);
        return res.status(204).send();
    } catch (err) {
        return next(err);
    }
}

export async function restoreProductionFile(req: Request<{ fileId: string }>, res: Response, next: NextFunction) {
    try {
        const id = req.params.fileId;
        if (!FILE_ID.test(id)) return fail(res, 400, "BAD_FILE_ID", "A file id is required", ["fileId"]);
        const state = req.body?.state;
        if (!(RESTORED_STATES as readonly unknown[]).includes(state)) return fail(res, 400, "BAD_STATE", 'state must be "old" or "current"', ["state"]);
        const file = await ProductionFile.findById(id).lean<Rec>();
        if (file?.kind === "preview") return previewFollows(res);
        if (!file || !file.trashedAt) return fail(res, 404, "FILE_NOT_FOUND", "No file in the trash with this id");
        if (!file.trashPending) {
            try {
                await drive.untrashNow(file.driveFileId);
            } catch (err: any) {
                const status = Number(err?.response?.status ?? err?.code);
                if (status === 404) return fail(res, 410, "TRASH_EXPIRED", "Google Drive no longer has this file (its trash is emptied after 30 days)");
                throw err;
            }
        }
        const who = updatedByOf(req).updatedBy;
        const restored = await ProductionFile.findOneAndUpdate(
            { _id: id, trashedAt: { $exists: true } },
            { $set: { state, decidedBy: who ?? "", decidedAt: new Date() }, $unset: { trashedAt: "", trashedBy: "", trashPending: "" } },
            { returnDocument: "after" },
        ).lean<Rec>();
        if (!restored) return fail(res, 404, "FILE_NOT_FOUND", "No file in the trash with this id");
        recordAudit(req, res, {
            action: "update", collection: "productionFile", recordId: id, recordName: file.driveName || file.label || id,
            changes: [{ field: "trash", before: `Obsolete, in Drive's trash since ${new Date(file.trashedAt).toISOString()}`, after: `restored as ${state}` }],
        });
        recordEvent({
            kind: "productionFile.restore", who,
            record: file.workOrderID ? { kind: "workOrder", id: file.workOrderID } : { kind: "part", id: file.partID },
            message: `${whoOf(who)} restored ${file.label || file.driveName || "a file"} from Drive's trash as ${state === "current" ? "up to date" : "old"}`,
            details: { fileId: id, label: file.label ?? "", partID: file.partID, ...(file.workOrderID ? { workOrderID: file.workOrderID } : {}), state },
        });
        await queueDriveSync(id);
        return res.status(200).json(publicFile(restored));
    } catch (err) {
        return next(err);
    }
}
