/**
 * POST /db/workOrder/id/:id/files/:fileId/process (#59): run a line's G-code
 * through the team's processor (services/gcode/processGcode.ts) and save the
 * result as its new version. The processed file is a new current file
 * (processedFrom = the old one); the old one becomes Old (archive), like an
 * upload with replacedAs=old. Only on request, never on upload; a file is
 * processed once (409 ALREADY_PROCESSED). On any error nothing changes.
 */
import type { NextFunction, Request, Response } from "express";
import WorkOrder from "../../models/WorkOrder";
import Part from "../../models/Part";
import ProductionFile from "../../models/ProductionFile";
import { isBoughtType } from "../../../shared/util/parts/partType";
import { sniffFile } from "../../lib/fileSniff";
import { GcodeProcessError, looksProcessed, processGcode } from "../../services/gcode/processGcode";
import { PRODUCTION_MAX_BYTES, publicFile } from "../../services/productionFiles/productionFiles";
import { markReplaced, storeFile } from "../../services/productionFiles/storeFile";
import { drive } from "../../services/drive/driveClient";
import { recordAudit, viaOf } from "../../services/records/audit";
import { recordEvent, whoOf } from "../../services/records/events";
import { updatedByOf } from "../shared/upsert";
import { fail } from "../shared/fail";
import { workOrderLabel } from "../../lib/workOrderLabel";
import { hiddenOrderReply } from "./workOrderDeletes";
import { FILE_ID, isLineOf, needsProductionFolder, takeUploaderTurn, takeUploadSlot } from "./workOrderFiles";

type Rec = Record<string, any>;

/** Bigger G-code isn't processed (the output can be many times the input; security review of #59). */
export const PROCESS_MAX_INPUT_BYTES = 5 * 1024 * 1024;

export async function processWorkOrderFile(req: Request<{ id: string; fileId: string }>, res: Response, next: NextFunction) {
    try {
        const fileId = req.params.fileId;
        if (!FILE_ID.test(fileId)) return fail(res, 400, "BAD_FILE_ID", "A file id is required", ["fileId"]);
        if (needsProductionFolder(res, "gcode")) return;
        const order = await WorkOrder.findOne({ id: req.params.id }, { id: 1, serialNumber: 1, name: 1, bomID: 1, "parts.partID": 1, deletion: 1 }).lean<Rec>();
        if (!order) return fail(res, 404, "WORK_ORDER_NOT_FOUND", `Work order ${req.params.id} not found`);
        if (order.deletion) return hiddenOrderReply(res, order);

        const file = await ProductionFile.findOne({ _id: fileId, workOrderID: order.id }).lean<Rec>();
        if (!file) return fail(res, 404, "FILE_NOT_FOUND", "This file isn't one of this work order's");
        if (file.state === "obsolete" || file.trashedAt) return fail(res, 404, "FILE_REMOVED", "This file is obsolete and was moved to the trash");
        if (file.kind !== "gcode") return fail(res, 400, "NOT_GCODE", "Only G-code files can be processed");
        if (file.state !== "current" && file.state !== "pending") return fail(res, 409, "FILE_NOT_CURRENT", "Only a current or pending file can be processed: this one was replaced");
        if (file.processedFrom) return fail(res, 409, "ALREADY_PROCESSED", "This G-code was processed already");
        if (!(await isLineOf(order, file.partID))) return fail(res, 400, "PART_NOT_IN_WORK_ORDER", "This file's part isn't a line of this work order anymore");
        const part = await Part.findOne({ id: file.partID }, { id: 1, name: 1, catalogNumber: 1, revision: 1, geometryHash: 1, partType: 1, isStandardContent: 1, markedStandard: 1 }).lean<Rec>();
        if (!part || isBoughtType(part)) return fail(res, 400, "NOT_A_MADE_PART", "Files can be added only to parts the team makes");
        if (!takeUploaderTurn(res) || !takeUploadSlot(res)) return;

        let content: { data: Buffer };
        try {
            content = await drive.getFileContent(file.driveFileId);
        } catch (err: any) {
            const status = Number(err?.response?.status ?? err?.code);
            if (status === 404 || status === 400) return fail(res, 404, "FILE_NOT_FOUND", "The file is missing from Google Drive");
            console.error(`>>> [PRODUCTION FILE] couldn't read ${fileId} from Drive to process it:`, err?.message ?? err);
            return fail(res, 502, "DRIVE_FAILED", "Couldn't read the file from Google Drive");
        }
        if (content.data.length > PROCESS_MAX_INPUT_BYTES) return fail(res, 422, "PROCESS_FAILED", "Files over 5 MB can't be processed");
        let text: string;
        try {
            text = new TextDecoder("utf-8", { fatal: true }).decode(content.data);
        } catch {
            return fail(res, 422, "PROCESS_FAILED", "The file isn't UTF-8 text");
        }
        if (looksProcessed(text)) return fail(res, 409, "ALREADY_PROCESSED", "This G-code was processed already");
        let processed: string;
        try {
            processed = processGcode(text, undefined, { maxOutputBytes: PRODUCTION_MAX_BYTES });
        } catch (err) {
            if (err instanceof GcodeProcessError) return fail(res, 422, "PROCESS_FAILED", err.message);
            throw err;
        }
        const data = Buffer.from(processed, "utf8");
        if (data.length > PRODUCTION_MAX_BYTES) return fail(res, 422, "PROCESS_FAILED", "The processed file is larger than 20 MB");
        const sniffed = sniffFile("gcode", data);
        if (!sniffed) return fail(res, 422, "PROCESS_FAILED", "The processed file isn't valid G-code text");

        const who = updatedByOf(req).updatedBy || "";
        const saved = await storeFile({
            kind: "gcode", data, sniffed, part, label: file.label ?? "", workOrderID: order.id, inBom: true,
            uploadedBy: who, actedVia: viaOf(req, res), processedFrom: file._id,
        });
        const done = await markReplaced(file._id, saved._id, "old", who);
        if (!done) {
            // Replaced or decided meanwhile: take the new one back.
            await ProductionFile.deleteOne({ _id: saved._id });
            await drive.trashNow(saved.driveFileId).catch((e: any) => console.error(`[production files] couldn't trash ${saved.driveFileId} after a refused process:`, e?.message ?? e));
            return fail(res, 409, "FILE_CHANGED", "The file was replaced while it was being processed. Nothing was saved");
        }
        recordAudit(req, res, {
            action: "create", collection: "productionFile", recordId: saved._id, recordName: saved.driveName,
            changes: [
                { field: "file", before: null, after: `processed G-code for ${part.name || part.id} in work order ${workOrderLabel(order)} (${saved.size} bytes)` },
                { field: "replaces", before: file._id, after: `${file._id} -> old` },
            ],
        });
        recordEvent({
            kind: "workOrder.file", who, record: { kind: "workOrder", id: order.id, name: workOrderLabel(order) },
            message: `${whoOf(who)} processed the G-code for ${part.name || part.id} in work order ${workOrderLabel(order)}`,
            details: { fileId: saved._id, partID: part.id, kind: "gcode", processedFrom: file._id, replaced: file._id, replacedAs: "old" },
        });
        return res.status(201).json(publicFile(saved));
    } catch (err) {
        return next(err);
    }
}
