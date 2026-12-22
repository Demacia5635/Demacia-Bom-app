/**
 * The production-file routes Publish BOM uses (#40; services/productionFiles;
 * security review D2). All need a full sign-in (the access gate); deciding
 * states and saving drawings need the extension's session.
 *
 * POST /db/part/files/pending { partIDs, bomID? } -> [{ partID, name, catalogNumber, files }]
 *   With bomID: only that BOM's files (the same scope as /files/states).
 *   The parts (of those asked) whose files wait for a decision, checked now.
 * POST /db/part/files/states { states: { [partID]: "current" | "old" | "obsolete" }, bomID? }
 *   Decides every pending file of each part (the person's choice per part).
 *   Every key must be a part with pending files (with bomID: on that BOM's
 *   work orders, or a drawing of a part in it), else 400 NOTHING_PENDING
 *   with the bad keys, and nothing changes. With bomID only those files are
 *   decided. One audit entry and event per part. Drawings are never obsolete
 *   (the user's rule: they're updated later): "obsolete" makes a part's
 *   drawings Old and its G-code and pictures Obsolete; for a part whose
 *   pending files (in scope) are all drawings it's 400 DRAWING_CANT_BE_OBSOLETE
 *   with partIDs, and nothing changes.
 * POST /db/part/drawings/exports { partIDs } -> { [partID]: microversion }
 *   The drawing tab version each part's drawing was last saved from.
 * POST /db/part/drawing?partID=&eid=&mv=&tabName=
 *   The drawing PDF (application/octet-stream, 20 MB at most). The Onshape
 *   document comes from the part record; the link is built here. An
 *   unchanged microversion saves nothing.
 */
import type { NextFunction, Request, Response } from "express";
import Part from "../../models/Part";
import WorkOrder from "../../models/WorkOrder";
import { bomLineIDs } from "../workOrders/workOrderSummary";
import Bom from "../../models/Bom";
import ProductionFile from "../../models/ProductionFile";
import { isBoughtType } from "../../../shared/util/parts/partType";
import { displayLabel, sniffFile } from "../../lib/fileSniff";
import { DECIDED_STATES, decidePending, markPendingFor, publicFile, refreshPending, type DecidedState } from "../../services/productionFiles/productionFiles";
import { storeFile } from "../../services/productionFiles/storeFile";
import { queuePreview } from "../../services/productionFiles/preview/drawingPreviews";
import { PART_ID, needsProductionFolder, takeUploadSlot, takeUploaderTurn } from "../workOrders/workOrderFiles";
import { recordAudit, viaOf } from "../../services/records/audit";
import { recordEvent, whoOf } from "../../services/records/events";
import { updatedByOf } from "../shared/upsert";
import { fail } from "../shared/fail";
import { recordTrash } from "../../services/productionFiles/trashRecords";

type Rec = Record<string, any>;
const MAX_IDS = 500;
const HEX24 = /^[0-9a-f]{24}$/;


/** { partIDs: [...] }: 1-500 part IDs, or null after answering 400. */
function partIDsOf(req: Request, res: Response): string[] | null {
    const ids = req.body?.partIDs;
    if (!Array.isArray(ids) || ids.length > MAX_IDS || !ids.every((id) => typeof id === "string" && PART_ID.test(id))) {
        fail(res, 400, "BAD_PART_IDS", `partIDs must be a list of up to ${MAX_IDS} part IDs`, ["partIDs"]);
        return null;
    }
    return [...new Set(ids as string[])];
}

/** The extension's signed-in session, or false after answering 403. */
function extensionOnly(res: Response): boolean {
    if (res.locals.user?.client === "extension") return true;
    fail(res, 403, "EXTENSION_ONLY", "This is done from Publish BOM in the extension");
    return false;
}

/**
 * The optional bomID's scope: a file is in it when it's on one of that BOM's
 * work orders, or is a drawing of a part in the BOM. Everything without a
 * bomID. Null after answering 400 for a bad one.
 */
async function bomScopeOf(req: Request, res: Response): Promise<{ bomID?: string; inScope: (file: Rec) => boolean } | null> {
    const bomID = req.body?.bomID;
    if (bomID === undefined) return { inScope: () => true };
    if (typeof bomID !== "string" || !PART_ID.test(bomID)) {
        fail(res, 400, "BAD_BOM_ID", "bomID must be a BOM ID", ["bomID"]);
        return null;
    }
    const [lines, orders] = await Promise.all([bomLineIDs(bomID), WorkOrder.find({ bomID }, { id: 1 }).lean<Rec[]>()]);
    const orderIDs = new Set(orders.map((o) => o.id));
    return { bomID, inScope: (file) => (file.workOrderID ? orderIDs.has(file.workOrderID) : lines.has(file.partID)) };
}

export async function listPendingFiles(req: Request, res: Response, next: NextFunction) {
    try {
        const partIDs = partIDsOf(req, res);
        if (!partIDs) return;
        const scope = await bomScopeOf(req, res);
        if (!scope) return;
        await refreshPending(partIDs);
        const files = partIDs.length
            ? (await ProductionFile.find({ partID: { $in: partIDs }, state: "pending", trashedAt: { $exists: false }, kind: { $ne: "preview" } }).sort({ createdAt: 1 }).lean<Rec[]>()).filter(scope.inScope)
            : [];
        const ids = [...new Set(files.map((f) => f.partID as string))];
        const parts = new Map((await Part.find({ id: { $in: ids } }, { id: 1, name: 1, catalogNumber: 1 }).lean<Rec[]>()).map((p) => [p.id, p]));
        return res.status(200).json(ids.map((partID) => ({
            partID,
            name: parts.get(partID)?.name ?? "",
            catalogNumber: parts.get(partID)?.catalogNumber ?? "",
            files: files.filter((f) => f.partID === partID).map((f) => publicFile(f)),
        })));
    } catch (err) {
        return next(err);
    }
}

export async function setFileStates(req: Request, res: Response, next: NextFunction) {
    try {
        if (!extensionOnly(res)) return;
        const states = req.body?.states;
        const entries = states && typeof states === "object" && !Array.isArray(states) ? Object.entries(states) : null;
        if (!entries || entries.length === 0 || entries.length > MAX_IDS
            || !entries.every(([id, state]) => PART_ID.test(id) && (DECIDED_STATES as readonly unknown[]).includes(state))) {
            return fail(res, 400, "BAD_STATES", `states must map up to ${MAX_IDS} part IDs to "current", "old" or "obsolete"`, ["states"]);
        }
        const scope = await bomScopeOf(req, res);
        if (!scope) return;
        const { bomID, inScope } = scope;
        // Everything is checked before anything changes: each part must have pending files (in the BOM's scope, when given).
        const partIDs = entries.map(([id]) => id);
        const pending = (await ProductionFile.find({ partID: { $in: partIDs }, state: "pending", trashedAt: { $exists: false }, kind: { $ne: "preview" } }, { partID: 1, workOrderID: 1, kind: 1 }).lean<Rec[]>()).filter(inScope);
        const decidable = new Set(pending.map((f) => f.partID));
        const badKeys = partIDs.filter((id) => !decidable.has(id));
        if (badKeys.length) {
            return res.status(400).json({
                code: "NOTHING_PENDING", message: "Some parts have no files waiting for a decision here: nothing was changed", fields: ["states"], partIDs: badKeys,
            });
        }
        // Drawings are Up to date or Old only (the user's rule): Obsolete for a part with nothing but drawings is refused.
        const notDrawing = new Set(pending.filter((f) => f.kind !== "drawing").map((f) => f.partID));
        const drawingKeys = entries.filter(([id, state]) => state === "obsolete" && !notDrawing.has(id)).map(([id]) => id);
        if (drawingKeys.length) {
            return res.status(400).json({
                code: "DRAWING_CANT_BE_OBSOLETE", message: "A drawing can be Up to date or Old, not Obsolete: nothing was changed", fields: ["states"], partIDs: drawingKeys,
            });
        }
        const who = updatedByOf(req).updatedBy || "";
        const result: Record<string, ReturnType<typeof publicFile>[]> = {};
        for (const [partID, state] of entries as [string, DecidedState][]) {
            // With a bomID, only that BOM's files change; another BOM's wait for its own Publish BOM.
            const changed = await decidePending(partID, state, who, inScope);
            result[partID] = changed.map((f) => publicFile(f));
            if (!changed.length) continue;
            const name = changed[0].catalogNumber || partID;
            const labels = changed.map((f) => f.label || f.driveName || f._id);
            const shown = state === "current" ? "up to date" : state;
            // One audit entry and one event per part, so the Activity page shows each choice.
            recordAudit(req, res, {
                action: "update", collection: "productionFile", recordId: partID, recordName: name,
                changes: changed.map((f) => ({ field: `${f.label || f._id} (${f._id}).state`, before: "pending", after: f.state })),
            });
            for (const f of changed) if (f.state === "obsolete") recordTrash(req, res, f, who, "Obsolete chosen in Publish BOM");
            recordEvent({
                kind: "part.filesDecided", who, record: { kind: "part", id: partID, name },
                message: `${whoOf(who)} marked ${labels.join(", ")} of ${name} as ${shown}`,
                details: { partID, from: "pending", to: state, fileIds: changed.map((f) => f._id), labels, ...(typeof bomID === "string" ? { bomID } : {}) },
            });
        }
        return res.status(200).json({ files: result });
    } catch (err) {
        return next(err);
    }
}

export async function lastDrawingExports(req: Request, res: Response, next: NextFunction) {
    try {
        const partIDs = partIDsOf(req, res);
        if (!partIDs) return;
        const drawings = partIDs.length
            ? await ProductionFile.find({ kind: "drawing", partID: { $in: partIDs }, state: { $in: ["current", "pending"] }, trashedAt: { $exists: false } }, { partID: 1, onshape: 1, createdAt: 1 }).sort({ createdAt: 1 }).lean<Rec[]>()
            : [];
        // The newest one per part.
        const exports: Record<string, string> = {};
        for (const d of drawings) if (d.onshape?.microversion) exports[d.partID] = d.onshape.microversion;
        return res.status(200).json(exports);
    } catch (err) {
        return next(err);
    }
}

/** Before the body: everything but the bytes. An unchanged microversion answers 200 { unchanged: true } here. */
export async function checkDrawingUpload(req: Request, res: Response, next: NextFunction) {
    try {
        if (!extensionOnly(res)) return;
        if (needsProductionFolder(res, "drawing")) return;
        const q = req.query;
        const partID = typeof q.partID === "string" ? q.partID : "";
        if (!PART_ID.test(partID)) return fail(res, 400, "BAD_PART_ID", "partID must be a part ID", ["partID"]);
        const eid = typeof q.eid === "string" ? q.eid : "";
        const mv = typeof q.mv === "string" ? q.mv : "";
        if (!HEX24.test(eid)) return fail(res, 400, "BAD_ELEMENT_ID", "eid must be an Onshape element ID (24 hex)", ["eid"]);
        if (!HEX24.test(mv)) return fail(res, 400, "BAD_MICROVERSION", "mv must be an Onshape microversion ID (24 hex)", ["mv"]);
        if (q.tabName !== undefined && typeof q.tabName !== "string") return fail(res, 400, "BAD_LABEL", "tabName must be text", ["tabName"]);

        const part = await Part.findOne({ id: partID }, { id: 1, name: 1, catalogNumber: 1, revision: 1, geometryHash: 1, onshapeID: 1, partType: 1, isStandardContent: 1, markedStandard: 1 }).lean<Rec>();
        if (!part || isBoughtType(part)) return fail(res, 400, "NOT_A_MADE_PART", "Drawings are saved only for parts the team makes", ["partID"]);
        const o = part.onshapeID ?? {};
        if (!HEX24.test(o.documentID ?? "") || !["w", "v", "m"].includes(o.wvmType) || !HEX24.test(o.wvmID ?? "")) {
            return fail(res, 400, "PART_HAS_NO_DOCUMENT", "The part's Onshape document isn't saved: publish the part first", ["partID"]);
        }
        const previous = await ProductionFile.find({ kind: "drawing", partID, state: { $in: ["current", "pending"] }, trashedAt: { $exists: false } }).lean<Rec[]>();
        if (previous.some((d) => d.onshape?.microversion === mv && d.onshape?.elementID === eid)) return res.status(200).json({ unchanged: true });
        if (!takeUploaderTurn(res) || !takeUploadSlot(res)) return;
        res.locals.drawing = {
            part, previous, label: displayLabel(q.tabName),
            onshape: { documentID: o.documentID, wvmType: o.wvmType, wvmID: o.wvmID, elementID: eid, microversion: mv },
        };
        return next();
    } catch (err) {
        return next(err);
    }
}

export async function uploadDrawing(req: Request, res: Response, next: NextFunction) {
    try {
        const { part, previous, label, onshape } = res.locals.drawing as Rec;
        const data = req.body;
        if (!Buffer.isBuffer(data) || data.length === 0) return fail(res, 400, "EMPTY_FILE", "The file is empty");
        const sniffed = sniffFile("drawing", data);
        if (!sniffed) return fail(res, 400, "BAD_FILE_TYPE", "Drawings must be PDF files");
        const who = updatedByOf(req).updatedBy || "";
        const inBom = !!(await Bom.exists({ "parts.partID": part.id }));
        const saved = await storeFile({ kind: "drawing", data, sniffed, part, label, inBom, uploadedBy: who, actedVia: viaOf(req, res), onshape });
        // Never old/obsolete by itself: the earlier drawings wait for Publish BOM.
        await markPendingFor(previous as Rec[], "newDrawing");
        // Its preview is drawn after this reply, in the background (never fails the save).
        queuePreview(saved._id);
        recordAudit(req, res, {
            action: "create", collection: "productionFile", recordId: saved._id, recordName: saved.driveName,
            changes: [{ field: "drawing", before: previous.length ? (previous as Rec[]).map((d) => d._id).join(", ") : null, after: `${part.name || part.id}: drawing tab ${onshape.elementID} @ ${onshape.microversion}` }],
        });
        recordEvent({
            kind: "part.drawing", who, record: { kind: "part", id: part.id, name: part.name },
            message: `${whoOf(who)} saved the drawing of ${part.name || part.id}`,
            details: { fileId: saved._id, pending: (previous as Rec[]).map((d) => d._id) },
        });
        return res.status(201).json(publicFile(saved));
    } catch (err) {
        return next(err);
    }
}
