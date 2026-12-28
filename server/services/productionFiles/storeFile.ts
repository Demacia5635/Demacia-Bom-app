/**
 * Saving one production file (#40): into Drive with the server's name in the
 * part's assembly folder, then its record. Called only after the whole body
 * was read and sniffed, so an aborted or refused upload never reaches Drive;
 * if the record can't be written, the Drive file goes to the trash.
 */
import { randomUUID } from "node:crypto";
import ProductionFile from "../../models/ProductionFile";
import { drive } from "../drive/driveClient";
import type { ProductionKind, Sniffed } from "../../lib/fileSniff";
import { driveNameOf, obsoleteSet, partFolder, queueDriveSync, type DecidedState } from "./productionFiles";

type Rec = Record<string, any>;

export interface NewFile {
    kind: ProductionKind;
    data: Buffer;
    sniffed: Sniffed;
    /** The stored part (revision, geometry hash and catalog number come from it). */
    part: Rec;
    workOrderID?: string;
    label: string;
    inBom: boolean;
    uploadedBy: string;
    actedVia: string;
    /** G-code made by "Process" from this file (_id). */
    processedFrom?: string;
    onshape?: { documentID: string; wvmType: string; wvmID: string; elementID: string; microversion: string };
}

export async function storeFile(input: NewFile): Promise<Rec> {
    const { kind, data, sniffed, part, workOrderID } = input;
    const scope = workOrderID ? { workOrderID, partID: part.id, kind } : { partID: part.id, kind };
    const seq = (await ProductionFile.countDocuments(scope)) + 1;
    const record: Rec = {
        _id: randomUUID(),
        kind,
        partID: part.id,
        ...(workOrderID ? { workOrderID } : {}),
        label: input.label,
        mimeType: sniffed.mimeType,
        ext: sniffed.ext,
        size: data.length,
        seq,
        catalogNumber: typeof part.catalogNumber === "string" ? part.catalogNumber.trim() : "",
        ...(Number.isInteger(part.revision) ? { revision: part.revision } : {}),
        ...(typeof part.geometryHash === "string" && part.geometryHash ? { geometryHash: part.geometryHash } : {}),
        inBom: input.inBom,
        state: "current",
        uploadedBy: input.uploadedBy,
        actedVia: input.actedVia,
        ...(input.processedFrom ? { processedFrom: input.processedFrom } : {}),
        ...(input.onshape ? { onshape: input.onshape } : {}),
    };
    const folderId = await partFolder(part.id, kind);
    const driveName = driveNameOf(record, "current");
    const uploaded = await drive.uploadFile({ buffer: data, fileName: driveName, mimeType: sniffed.mimeType, folderId });
    try {
        const created = await ProductionFile.create({ ...record, driveFileId: uploaded.id, folderId, driveName });
        return created.toObject() as Rec;
    } catch (err) {
        await drive.trashNow(uploaded.id).catch((e: any) => console.error(`[production files] couldn't trash ${uploaded.id} after a failed save:`, e?.message ?? e));
        throw err;
    }
}

/** A replaced file: old (moved to the archive) or obsolete (to Drive's trash), the uploader's pick; points at its replacement. */
export async function markReplaced(fileId: string, byFileId: string, state: Exclude<DecidedState, "current">, who: string): Promise<Rec | null> {
    const replaced = await ProductionFile.findOneAndUpdate(
        // Drawings are never obsolete (the route refuses it first).
        { _id: fileId, state: { $in: ["current", "pending"] }, ...(state === "obsolete" ? { kind: { $ne: "drawing" } } : {}) },
        { $set: { state, replacedBy: byFileId, decidedBy: who, decidedAt: new Date(), ...(state === "obsolete" ? obsoleteSet(who) : {}) }, $unset: { pendingReason: "", pendingSince: "" } },
        { returnDocument: "after" },
    ).lean<Rec>();
    if (replaced) void queueDriveSync(fileId);
    return replaced;
}
