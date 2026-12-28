/**
 * G-code and pictures on work-order lines, drawings uploaded by hand, and
 * downloading any production file (#40; services/productionFiles; security
 * review D2).
 *
 * POST /db/workOrder/id/:id/files?partID=&kind=gcode|picture|drawing&label=[&replaces=&replacedAs=old|obsolete]
 *   A drawing's replacedAs is old only (drawings are never obsolete: 400 DRAWING_CANT_BE_OBSOLETE).
 *   kind=drawing (a PDF) belongs to the part, not the work order: it shows on
 *   every work order with the part, and replaces / the 20-file cap count the
 *   part's drawings. Nothing Onshape comes with it (no link): until the
 *   extension saves drawings itself (POST /db/part/drawing), they are
 *   uploaded here by hand.
 *   The body is the file itself (Content-Type application/octet-stream, at
 *   most 20 MB, one file per request). Everything that doesn't need the bytes
 *   is checked first (checkWorkOrderUpload); the type comes from the bytes
 *   (fileSniff.ts); only then is anything written to Drive.
 * GET /db/workOrder/id/:id/files: the work order's files and its parts' drawings.
 * GET /db/workOrder/files/:fileId/content: one file, through this server only.
 */
import express, { type NextFunction, type Request, type Response } from "express";
import WorkOrder from "../../models/WorkOrder";
import Part from "../../models/Part";
import Bom from "../../models/Bom";
import ProductionFile from "../../models/ProductionFile";
import { isBoughtType } from "../../../shared/util/parts/partType";
import { displayLabel, sniffFile, type ProductionKind } from "../../lib/fileSniff";
import { queuePreview } from "../../services/productionFiles/preview/drawingPreviews";
import { isPreviewPng } from "../../services/productionFiles/preview/previewRender";
import { hiddenOrderReply } from "./workOrderDeletes";
import { bomLineIDs } from "./workOrderSummary";
import { driveNameOf, MAX_FILES_PER_LINE, PRODUCTION_MAX_BYTES, productionConfigured, publicFile, refreshPending, retryPendingTrash } from "../../services/productionFiles/productionFiles";
import { markReplaced, storeFile } from "../../services/productionFiles/storeFile";
import { chargeUploadBody, uploadGateFor } from "../../services/limits/uploadLimiter";
import { takeUserUpload, uploaderKey } from "../../services/limits/userUploadLimiter";
import { takeDownload } from "../../services/limits/downloadLimiter";
import { drive } from "../../services/drive/driveClient";
import { recordAudit, viaOf } from "../../services/records/audit";
import { recordEvent, whoOf } from "../../services/records/events";
import { updatedByOf } from "../shared/upsert";
import { fail } from "../shared/fail";
import { workOrderLabel } from "../../lib/workOrderLabel";
import { recordTrash } from "../../services/productionFiles/trashRecords";

type Rec = Record<string, any>;

/** A part ID as work orders hold them (Onshape keys; may contain "/"), checked before any query. */
export const PART_ID = /^[\w\-./:]{1,200}$/;
/** Our file ids (UUIDs). */
export const FILE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const UPLOAD_KINDS = ["gcode", "picture", "drawing"] as const;
const REPLACED_AS = ["old", "obsolete"] as const;
const isUploadKind = (value: unknown): value is (typeof UPLOAD_KINDS)[number] => (UPLOAD_KINDS as readonly unknown[]).includes(value);
/** Production uploads read at once on the whole server; more get 503. */
const MAX_ACTIVE_UPLOADS = 3;
let activeUploads = 0;


/** A query value as one string (express may give arrays), or undefined. */
const one = (value: unknown) => (typeof value === "string" ? value : undefined);

/** This kind's Drive root not set: 503. Shared by both upload routes. */
export function needsProductionFolder(res: Response, kind: ProductionKind): boolean {
    if (productionConfigured(kind)) return false;
    fail(res, 503, "FILES_NOT_CONFIGURED", kind === "drawing"
        ? "Drawings aren't set up yet (the Drawings Drive folder)."
        : "Work-order files aren't set up yet (the CNC files Drive folder).");
    return true;
}

/** One of the few production uploads read at once (503 when busy); freed when the response ends. */
export function takeUploadSlot(res: Response): boolean {
    if (activeUploads >= MAX_ACTIVE_UPLOADS) {
        res.setHeader("Retry-After", "5");
        fail(res, 503, "UPLOADS_BUSY", "Other files are being uploaded right now. Try again in a few seconds.");
        return false;
    }
    activeUploads++;
    res.once("close", () => { activeUploads--; });
    return true;
}

/** The person's upload count (60 an hour); false after answering 429. */
export function takeUploaderTurn(res: Response): boolean {
    const wait = takeUserUpload(uploaderKey(res.locals.user));
    if (!wait) return true;
    res.setHeader("Retry-After", String(wait));
    fail(res, 429, "TOO_MANY_UPLOADS", "Too many files uploaded in the last hour. Try again later.");
    return false;
}

/** Only application/octet-stream bodies (415 otherwise), read up to 20 MB (413 past it). */
export const productionBody = [
    (req: Request, res: Response, next: NextFunction) =>
        (req.get("Content-Type") ?? "").split(";")[0].trim().toLowerCase() === "application/octet-stream"
            ? next()
            : fail(res, 415, "BAD_CONTENT_TYPE", "Send the file as application/octet-stream"),
    uploadGateFor(PRODUCTION_MAX_BYTES, "work-order files"),
    express.raw({ type: "application/octet-stream", limit: PRODUCTION_MAX_BYTES, verify: chargeUploadBody }),
];

/** Whether the part is one of the work order's lines: stored, or in its live BOM. */
export async function isLineOf(order: Rec, partID: string): Promise<boolean> {
    if ((order.parts ?? []).some((p: Rec) => p?.partID === partID)) return true;
    return typeof order.bomID === "string" && order.bomID !== "" && (await bomLineIDs(order.bomID)).has(partID);
}

/** Before the body is read: everything but the bytes. Leaves res.locals.upload for the handler. */
export async function checkWorkOrderUpload(req: Request<{ id: string }>, res: Response, next: NextFunction) {
    try {
        const kindRaw = one(req.query.kind);
        if (!isUploadKind(kindRaw)) return fail(res, 400, "BAD_KIND", "kind must be gcode, picture or drawing", ["kind"]);
        const kind = kindRaw;
        if (needsProductionFolder(res, kind)) return;
        const partID = one(req.query.partID);
        if (!partID || !PART_ID.test(partID)) return fail(res, 400, "BAD_PART_ID", "partID must be a part ID", ["partID"]);
        const replaces = one(req.query.replaces);
        if (req.query.replaces !== undefined && (!replaces || !FILE_ID.test(replaces))) return fail(res, 400, "BAD_REPLACES", "replaces must be a file id", ["replaces"]);
        const replacedAs = one(req.query.replacedAs) ?? "old";
        if (!(REPLACED_AS as readonly string[]).includes(replacedAs)) return fail(res, 400, "BAD_REPLACED_AS", "replacedAs must be old or obsolete", ["replacedAs"]);
        if (kind === "drawing" && replacedAs === "obsolete") return fail(res, 400, "DRAWING_CANT_BE_OBSOLETE", "A replaced drawing becomes Old; drawings are never obsolete", ["replacedAs"]);
        if (req.query.label !== undefined && typeof req.query.label !== "string") return fail(res, 400, "BAD_LABEL", "label must be text", ["label"]);

        const order = await WorkOrder.findOne({ id: req.params.id }, { id: 1, serialNumber: 1, name: 1, bomID: 1, "parts.partID": 1, deletion: 1 }).lean<Rec>();
        if (!order) return fail(res, 404, "WORK_ORDER_NOT_FOUND", `Work order ${req.params.id} not found`);
        if (order.deletion) return hiddenOrderReply(res, order);
        if (!(await isLineOf(order, partID))) return fail(res, 400, "PART_NOT_IN_WORK_ORDER", "This part isn't a line of this work order", ["partID"]);
        const part = await Part.findOne({ id: partID }, { id: 1, name: 1, catalogNumber: 1, revision: 1, geometryHash: 1, partType: 1, isStandardContent: 1, markedStandard: 1 }).lean<Rec>();
        if (!part || isBoughtType(part)) return fail(res, 400, "NOT_A_MADE_PART", "Files can be added only to parts the team makes", ["partID"]);

        // Drawings belong to the part; G-code and pictures to this line.
        const scope = kind === "drawing" ? { partID, kind } : { workOrderID: order.id, partID };
        let replaced: Rec | null = null;
        if (replaces) {
            replaced = await ProductionFile.findOne({ _id: replaces, ...scope, kind, state: { $in: ["current", "pending"] } }).lean<Rec>();
            if (!replaced) return fail(res, 404, "FILE_NOT_FOUND", kind === "drawing" ? "The drawing to replace isn't one of this part's" : "The file to replace isn't on this line", ["replaces"]);
        }
        const open = await ProductionFile.countDocuments({ ...scope, state: { $in: ["current", "pending"] }, trashedAt: { $exists: false } });
        const freed = replaced && ["current", "pending"].includes(replaced.state) ? 1 : 0;
        if (open - freed >= MAX_FILES_PER_LINE) {
            return fail(res, 409, "TOO_MANY_FILES", kind === "drawing"
                ? `A part may have up to ${MAX_FILES_PER_LINE} drawings: replace one instead`
                : `A line may have up to ${MAX_FILES_PER_LINE} files: replace one instead`);
        }
        if (!takeUploaderTurn(res) || !takeUploadSlot(res)) return;
        res.locals.upload = { order, part, kind, label: displayLabel(req.query.label), replaced, replacedAs };
        return next();
    } catch (err) {
        return next(err);
    }
}

/** After the body: sniff, save to Drive and the database, archive a replaced file. */
export async function uploadWorkOrderFile(req: Request<{ id: string }>, res: Response, next: NextFunction) {
    try {
        const { order, part, kind, label, replaced, replacedAs } = res.locals.upload as Rec;
        const data = req.body;
        if (!Buffer.isBuffer(data) || data.length === 0) return fail(res, 400, "EMPTY_FILE", "The file is empty");
        const sniffed = sniffFile(kind, data);
        if (!sniffed) {
            return fail(res, 400, "BAD_FILE_TYPE", kind === "gcode"
                ? "G-code must be a text file (UTF-8), not HTML, XML or a binary file"
                : kind === "drawing" ? "Drawings must be PDF files" : "Pictures must be PNG, JPEG or WebP images");
        }
        const who = updatedByOf(req).updatedBy || "";
        const drawing = kind === "drawing";
        const saved = await storeFile({
            kind, data, sniffed, part, label,
            ...(drawing ? { inBom: !!(await Bom.exists({ "parts.partID": part.id })) } : { workOrderID: order.id, inBom: true }),
            uploadedBy: who, actedVia: viaOf(req, res),
        });
        if (replaced) {
            const done = await markReplaced(replaced._id, saved._id, replacedAs, who);
            if (done?.state === "obsolete") recordTrash(req, res, done, who, `replaced by ${saved._id}`);
        }
        const what = kind === "gcode" ? "G-code" : drawing ? "a drawing" : "a picture";
        recordAudit(req, res, {
            action: "create", collection: "productionFile", recordId: saved._id, recordName: saved.driveName,
            changes: [
                { field: "file", before: null, after: `${what} for ${part.name || part.id} in work order ${workOrderLabel(order)} (${saved.mimeType}, ${saved.size} bytes)` },
                ...(replaced ? [{ field: "replaces", before: replaced._id, after: `${replaced._id} -> ${replacedAs}` }] : []),
            ],
        });
        recordEvent(drawing
            ? {
                kind: "part.drawing", who, record: { kind: "part", id: part.id, name: part.name },
                message: `${whoOf(who)} ${replaced ? "replaced" : "added"} a drawing of ${part.name || part.id} (by hand, from work order ${workOrderLabel(order)})`,
                details: { fileId: saved._id, workOrderID: order.id, byHand: true, ...(replaced ? { replaced: [replaced._id], replacedAs } : {}) },
            }
            : {
                kind: "workOrder.file", who, record: { kind: "workOrder", id: order.id, name: workOrderLabel(order) },
                message: `${whoOf(who)} ${replaced ? "replaced" : "added"} ${what} for ${part.name || part.id} in work order ${workOrderLabel(order)}`,
                details: { fileId: saved._id, partID: part.id, kind, ...(replaced ? { replaced: replaced._id, replacedAs } : {}) },
            });
        // Its preview is drawn after this reply, in the background (never fails the upload).
        if (drawing) queuePreview(saved._id);
        return res.status(201).json(publicFile(saved));
    } catch (err) {
        return next(err);
    }
}

/** GET /db/workOrder/id/:id/files: { files, drawings }, states checked now. */
export async function listWorkOrderFiles(req: Request<{ id: string }>, res: Response, next: NextFunction) {
    try {
        const order = await WorkOrder.findOne({ id: req.params.id }, { id: 1, bomID: 1, "parts.partID": 1, deletion: 1 }).lean<Rec>();
        if (!order || order.deletion?.state === "deleted") return fail(res, 404, "WORK_ORDER_NOT_FOUND", `Work order ${req.params.id} not found`);
        const lineIDs = new Set<string>((order.parts ?? []).map((p: Rec) => p?.partID).filter(Boolean));
        if (typeof order.bomID === "string" && order.bomID) for (const id of await bomLineIDs(order.bomID)) lineIDs.add(id);
        retryPendingTrash();
        const ownFiles = await ProductionFile.find({ workOrderID: order.id, state: { $in: ["current", "pending"] } }, { partID: 1 }).lean<Rec[]>();
        await refreshPending([...new Set([...lineIDs, ...ownFiles.map((f) => f.partID)])]);
        // Obsolete files aren't listed at all (the user's rule: obsolete means gone); their records and audit stay, the file in Drive's trash.
        const shown: Rec = { state: { $ne: "obsolete" }, trashedAt: { $exists: false } };
        const [files, drawings] = await Promise.all([
            ProductionFile.find({ workOrderID: order.id, ...shown }).sort({ createdAt: 1 }).lean<Rec[]>(),
            lineIDs.size ? ProductionFile.find({ kind: "drawing", partID: { $in: [...lineIDs] }, ...shown }).sort({ createdAt: 1 }).lean<Rec[]>() : [],
        ]);
        // A drawing's preview shows only as its previewId (never as a file of its own).
        const previews = drawings.length
            ? await ProductionFile.find({ kind: "preview", previewOf: { $in: drawings.map((d) => d._id) }, trashedAt: { $exists: false } }, { _id: 1, previewOf: 1 }).lean<Rec[]>()
            : [];
        const previewIdOf = new Map(previews.map((p) => [p.previewOf as string, p._id as string]));
        return res.status(200).json({ files: files.map((f) => publicFile(f)), drawings: drawings.map((d) => publicFile(d, previewIdOf.get(d._id))) });
    } catch (err) {
        return next(err);
    }
}

/** RFC 6266 filename for Content-Disposition: plain ASCII, and the UTF-8 name. */
function dispositionName(name: string): string {
    const ascii = name.replace(/[^\x20-\x7e]/g, "_").replace(/["\\]/g, "_");
    return `filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

const INLINE_TYPES = new Set(["image/png", "image/jpeg", "image/webp"]);

/** GET /db/workOrder/files/:fileId/content: the file, from Drive, with safe headers. */
export async function getProductionFileContent(req: Request<{ fileId: string }>, res: Response, next: NextFunction) {
    try {
        const id = req.params.fileId;
        if (!FILE_ID.test(id)) return fail(res, 400, "BAD_FILE_ID", "A file id is required", ["fileId"]);
        const file = await ProductionFile.findById(id).lean<Rec>();
        if (!file) return fail(res, 404, "FILE_NOT_FOUND", "File not found");
        // Refused as soon as it's obsolete, whatever happened in Drive yet.
        if (file.state === "obsolete" || file.trashedAt) return fail(res, 404, "FILE_REMOVED", "This file is obsolete and was moved to the trash");
        // A drawing's preview: only while its drawing is there (the same check as the drawing's own download), and only as a PNG.
        if (file.kind === "preview") {
            const drawing = typeof file.previewOf === "string" ? await ProductionFile.findOne({ _id: file.previewOf, kind: "drawing" }).lean<Rec>() : null;
            if (!drawing || drawing.trashedAt || drawing.state === "obsolete" || file.mimeType !== "image/png") return fail(res, 404, "FILE_NOT_FOUND", "File not found");
        }
        if (file.workOrderID) {
            const order = await WorkOrder.findOne({ id: file.workOrderID }, { deletion: 1 }).lean<Rec>();
            if (!order || order.deletion?.state === "deleted") return fail(res, 404, "FILE_NOT_FOUND", "File not found");
        }
        const wait = takeDownload(req, file.size ?? 0);
        if (wait) {
            res.setHeader("Retry-After", String(wait));
            return fail(res, 429, "TOO_MANY_DOWNLOADS", "Too many file downloads from here today. Try again later.");
        }
        let content: { data: Buffer };
        try {
            content = await drive.getFileContent(file.driveFileId);
        } catch (err: any) {
            const status = Number(err?.response?.status ?? err?.code);
            if (status === 404 || status === 400) return fail(res, 404, "FILE_NOT_FOUND", "File not found");
            console.error(`>>> [PRODUCTION FILE] couldn't read ${id} from Drive:`, err?.message ?? err);
            return fail(res, 502, "DRIVE_FAILED", "Couldn't read the file from Google Drive");
        }
        const inline = INLINE_TYPES.has(file.mimeType);
        if (file.kind === "preview" && !isPreviewPng(content.data)) return fail(res, 404, "FILE_NOT_FOUND", "File not found");
        res.setHeader("Content-Type", file.kind === "gcode" ? "text/plain; charset=utf-8" : file.mimeType);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Content-Security-Policy", "sandbox; default-src 'none'");
        res.setHeader("Content-Disposition", `${inline ? "inline" : "attachment"}; ${dispositionName(driveNameOf(file, file.state))}`);
        // Checked again on every open (the ETag saves the download), so a file just made obsolete can't come from the cache.
        res.setHeader("Cache-Control", "private, no-cache");
        return res.status(200).send(content.data);
    } catch (err) {
        return next(err);
    }
}
