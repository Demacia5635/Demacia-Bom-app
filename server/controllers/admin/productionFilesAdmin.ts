/**
 * Admin routes for work-order files and drawings (#40, security review D2).
 *
 * POST /api/admin/production-files/:fileId/trash
 *   Makes the file obsolete and moves it to Drive's trash, like a member's
 *   Obsolete choice (database first, then Drive). It disappears from every list. Not for
 *   drawings: they're never obsolete (400 DRAWING_CANT_BE_OBSOLETE).
 *   A drawing's preview: 400 PREVIEW_FOLLOWS_DRAWING (it follows its drawing).
 *   There's no restore in the app (the user's rule: obsolete means gone; a
 *   file is brought back from Drive's trash by hand, if ever).
 * POST /api/admin/production-files/previews
 *   Queues a preview for every current, pending or old drawing without one
 *   (one render at a time; drawings that have one are skipped). Answers at
 *   once: { drawings, withPreview, queued, skipped } (skipped: the queue was
 *   full; run it again later). One audit entry per run, counts only.
 */
import type { NextFunction, Request, Response } from "express";
import ProductionFile from "../../models/ProductionFile";
import { FILE_ID } from "../workOrders/workOrderFiles";
import { obsoleteSet, queueDriveSync } from "../../services/productionFiles/productionFiles";
import { recordTrash } from "../../services/productionFiles/trashRecords";
import { queueMissingPreviews } from "../../services/productionFiles/preview/drawingPreviews";
import { recordAudit } from "../../services/records/audit";
import { updatedByOf } from "../shared/upsert";
import { fail } from "../shared/fail";

type Rec = Record<string, any>;

/** A preview is never acted on directly: it follows its drawing. */
const previewFollows = (res: Response) =>
    fail(res, 400, "PREVIEW_FOLLOWS_DRAWING", "A drawing's preview follows its drawing; it can't be trashed on its own");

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
