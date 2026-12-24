import { NextFunction, Request, Response } from "express";
import Bom from '../../models/Bom';
import Part from '../../models/Part';
import { loadBoms, partIDsOf } from './bomTree';
import { bomSaveClash, publishedElsewhere } from './bomNameClash';
import { plainRecord, recordAudit } from '../../services/records/audit';
import { RECORD_ID, validBodyOnshapeID } from '../../lib/onshapeIds';
import { rememberMovedOff, unsignedFileChangeProblem } from '../../services/auth/recentUploads';
import { scheduleOrganizeAfterSave } from '../../services/drive/driveOrganizer';
import { cleanUpdateBody, updatedByOf, upsertByID } from '../shared/upsert';
import { makeGetByIds } from '../shared/getByIds';
import { makeListAll } from '../shared/listAll';
import { imageFieldError } from "../../lib/imageFields";
import { recordTypeChange, resolvePartType } from "../parts/partTypeSave";
import { isWebsiteSave } from "../parts/websitePartFields";
import { refreshPendingLater } from "../../services/productionFiles/productionFiles";
import { isExtensionOrigin } from "../../middleware/access";

interface OnshapeID {
    documentID: string;
    wvmType: string;
    wvmID: string;
    elementID: string;
    bomID: string;
}

interface SubPartBody {
    partID: string;
    quantity?: number;
}

interface SubAssemblyBody {
    bomID: string;
    quantity?: number;
}

interface BomBody {
    name?: string;
    catalogNumber?: string;
    projectCatalogNumber?: string;
    description?: string;
    engineer?: string;

    parts?: SubPartBody[];
    subAssemblies?: SubAssemblyBody[];

    onshapeURL?: string;

    comments?: string;
    onshapeID?: OnshapeID;
}

function formID(onshapeID: OnshapeID): string {
    return `${onshapeID.documentID}_${onshapeID.wvmType}_${onshapeID.wvmID}_${onshapeID.elementID}_${onshapeID.bomID}`;
}

/** GET /all: every BOM, or one page of them (see makeListAll). */
export const getAllBoms = makeListAll(Bom, { id: 1 }, ["name", "catalogNumber", "projectCatalogNumber", "description", "id"]);

export async function getBomByID(
    req: Request<{ id: string}>,
    res: Response,
    next: NextFunction
) {
    try {
        const id = req.params.id;
        const bom = await Bom.findOne({ id: id });
        if (!bom)
            return res.status(404).json({ message: `Bom ${id} not found` });
        return res.status(200).json(bom);
    } catch (err) {
        return next(err);
    }
}

/**
 * GET /usedIn/:id: the BOMs that use this BOM as a sub-assembly ("Used in"),
 * by name: [{ id, name, catalogNumber, quantity, driveFileId, avatarID,
 * imageUrl, thumbnailURL }]. quantity is how many of it each one lists.
 * An empty list when nothing uses it (or it isn't saved).
 */
export async function getBomUsedIn(
    req: Request<{ id: string }>,
    res: Response,
    next: NextFunction
) {
    try {
        const id = req.params.id;
        const parents = await Bom.find(
            { "subAssemblies.bomID": id },
            { id: 1, name: 1, catalogNumber: 1, subAssemblies: 1, driveFileId: 1, avatarID: 1, imageUrl: 1, thumbnailURL: 1 },
        ).lean<Record<string, any>[]>();
        const usedIn = parents
            .map(({ subAssemblies, _id, ...parent }): Record<string, any> => ({
                ...parent,
                quantity: (subAssemblies ?? [])
                    .filter((sub: { bomID?: string }) => sub?.bomID === id)
                    .reduce((sum: number, sub: { quantity?: number }) => sum + (sub.quantity ?? 1), 0),
            }))
            .sort((a, b) => String(a.name ?? a.id).localeCompare(String(b.name ?? b.id)));
        return res.status(200).json(usedIn);
    } catch (err) {
        return next(err);
    }
}

const ONSHAPE_ID = /^[0-9a-f]{24}$/;

/**
 * GET /publishedElsewhere?documentID=&elementID=&wvmType=&wvmID=: whether
 * this Onshape assembly is already saved from another workspace or version
 * (then saving it from this one is refused), so the extension can warn
 * before anyone edits. Read-only.
 */
export async function getBomPublishedElsewhere(req: Request, res: Response, next: NextFunction) {
    try {
        const { documentID, elementID, wvmType, wvmID } = req.query;
        const bad = [["documentID", documentID], ["elementID", elementID], ["wvmID", wvmID]]
            .filter(([, value]) => typeof value !== "string" || !ONSHAPE_ID.test(value))
            .map(([field]) => field as string);
        if (typeof wvmType !== "string" || !/^[wvm]$/.test(wvmType)) bad.push("wvmType");
        if (bad.length) return res.status(400).json({ message: "documentID, elementID and wvmID must be Onshape IDs, and wvmType w, v or m", fields: bad });
        return res.status(200).json(await publishedElsewhere({
            documentID: documentID as string, elementID: elementID as string, wvmType: wvmType as string, wvmID: wvmID as string,
        }));
    } catch (err) {
        return next(err);
    }
}

/** Deepest sub-assembly level GET /tree/:id follows (the root is level 0). */
const MAX_TREE_DEPTH = 10;
/** Most BOMs one tree request returns. */
const MAX_TREE_BOMS = 2000;

/**
 * GET /tree/:id: a BOM with all its sub-assemblies and parts, in one request
 * instead of one per level:
 * { rootID, boms: [...], parts: [...], missing: { boms, parts }, truncated }.
 * boms includes the root; missing lists IDs the BOMs refer to that aren't
 * saved. One query per level, then one for all the parts. A BOM reached
 * twice (shared, or a cycle) is fetched once. truncated is true when the
 * tree went deeper than 10 levels or past 2000 BOMs; what's below is left out.
 */
export async function getBomTree(
    req: Request<{ id: string }>,
    res: Response,
    next: NextFunction
) {
    try {
        const rootID = req.params.id;
        const loaded = await loadBoms([rootID], MAX_TREE_DEPTH, MAX_TREE_BOMS);
        if (!loaded.boms.has(rootID))
            return res.status(404).json({ message: `Bom ${rootID} not found` });
        const boms = [...loaded.boms.values()];
        const missingBoms = loaded.missing;
        const truncated = loaded.truncated;
        const partIDs = partIDsOf(boms);

        const parts = partIDs.size ? await Part.find({ id: { $in: [...partIDs] } }).lean<Record<string, any>[]>() : [];
        const foundParts = new Set(parts.map((part) => part.id));
        const missingParts = [...partIDs].filter((id) => !foundParts.has(id));

        return res.status(200).json({
            rootID,
            boms,
            parts,
            missing: { boms: missingBoms, parts: missingParts },
            truncated,
        });
    } catch (err) {
        return next(err);
    }
}

export async function upsertBomByID(
    req: Request<{ id: string }, unknown, BomBody>,
    res: Response,
    next: NextFunction
) {
    try {
        const id = req.params.id;
        // Plain fields only, under $set: the body used to be passed as the
        // update itself, so {"$unset": ...} or {"$rename": ...} ran as operators.
        // The website saves no BOMs (security review D2): only the extension's publish does.
        if (isWebsiteSave(res.locals.user)) {
            return res.status(400).json({ code: "NOT_EDITABLE_ON_WEBSITE", message: "Assemblies are saved by the extension's publish, not the website", fields: Object.keys(cleanUpdateBody(req.body)) });
        }
        const fields = cleanUpdateBody(req.body);
        // The publish flag: not stored. publishedAt itself is the server's (SERVER_OWNED).
        // From the extension only: its session (Chrome's hosted panel runs on the
        // website's origin) or, unsigned, its Origin. Website sessions were refused above.
        const fromExtension = res.locals.user?.client === "extension" || isExtensionOrigin(req.get("Origin"));
        const published = fields.published === true && fromExtension;
        delete fields.published;
        if (!validBodyOnshapeID(fields.onshapeID, "bomID")) {
            return res.status(400).json({ message: "onshapeID must hold Onshape IDs (24-character hex, wvmType w, v or m)", fields: ["onshapeID"] });
        }
        // Each assembly needs its own folder name in the sorted Drive folders.
        const clash = await bomSaveClash(id, fields);
        if (clash) return res.status(409).json(clash);
        // The parts this save drops (listed before, not in the new list),
        // worked out before saving.
        // The whole stored BOM: for the dropped parts and the audit log.
        const before = await Bom.findOne({ id }).lean<Record<string, any>>();
        // Image fields: a Drive file ID, a data: image or empty (security review L9).
        const imageProblem = imageFieldError(fields, before);
        if (imageProblem) return res.status(400).json({ message: imageProblem.message, fields: [imageProblem.field] });
        // A new BOM's ID must look like Onshape's (security review H2).
        if (!before && !RECORD_ID.test(id)) {
            return res.status(400).json({ message: "A new BOM's ID must be documentID_wvmType_wvmID_elementID_bomID (Onshape IDs)", fields: ["id"] });
        }
        // Without a session, file fields may only point at fresh uploads (security review H4).
        if (!res.locals.user) {
            const fileProblem = await unsignedFileChangeProblem(before, fields);
            if (fileProblem) return res.status(403).json({ code: "FILE_CHANGE_NEEDS_SIGN_IN", message: fileProblem.message, fields: [fileProblem.field] });
        }
        // The part type (#44): checked, and always stored (partTypeSave.ts).
        const type = resolvePartType(fields, before, !!res.locals.user);
        if ("problem" in type) {
            const { status, ...reply } = type.problem;
            return res.status(status).json(reply);
        }
        fields.partType = type.partType;
        let dropped: string[] = [];
        if (Array.isArray(fields.parts)) {
            const listed = new Set((fields.parts as Record<string, any>[]).map((p) => p?.partID));
            dropped = [...new Set(((before?.parts ?? []) as Record<string, any>[]).map((p) => p?.partID))]
                .filter((partID): partID is string => typeof partID === "string" && partID !== "" && !listed.has(partID));
        }
        const { updatedBy } = updatedByOf(req);
        const { doc: bom, created } = await upsertByID(Bom, id, { $set: { ...fields, ...updatedByOf(req), id: id, ...(published ? { publishedAt: new Date() } : {}) } });
        // The files this save moved the BOM off may now be deleted without a session.
        rememberMovedOff(before, fields);
        recordAudit(req, res, {
            action: created ? "create" : "update", collection: "bom", recordId: id,
            recordName: (bom as Record<string, any> | null)?.name, before, after: plainRecord(bom),
        });
        if (type.from) recordTypeChange("bom", id, (bom as Record<string, any> | null)?.name || id, updatedBy, type.from, type.partType);
        // A minute after the publish's last save, in the background (never
        // fails this save): deletes the dropped parts no BOM uses by then,
        // and sorts its assembly's Drive files into folders. Only a signed-in
        // save may lead to deletes (security review H4): without a session,
        // anyone with the public client secret could save every BOM with no
        // parts and have the server delete them. An unsigned save's dropped
        // parts stay, for the /orphans page; the sort still runs (it only
        // moves files).
        const signedIn = !!res.locals.user;
        if (!signedIn && dropped.length) {
            console.log(`[bom save ${res.locals.requestId}] unsigned save of ${id} dropped ${dropped.length} part(s): not deleted automatically (sign-in needed); they stay for /orphans`);
        }
        scheduleOrganizeAfterSave(id, signedIn ? dropped : [], updatedBy ?? "");
        // Files of the parts it lists or dropped: "pending" when a part changed or left a work order's BOM (#40).
        const listed = Array.isArray(fields.parts) ? (fields.parts as Record<string, any>[]).map((p) => p?.partID).filter((p): p is string => typeof p === "string") : [];
        refreshPendingLater([...listed, ...dropped]);

        return res.status(created ? 201 : 200).json(bom);
    } catch (err) {
        return next(err);
    }
}

export async function getBomByOnshapeKey(
    req: Request<OnshapeID>,
    res: Response,
    next: NextFunction
) {
    try {
        const id = formID(req.params);
        const delegateReq = req as unknown as Request<{ id: string }>;
        delegateReq.params = { id: id };
        return getBomByID(delegateReq, res, next);
    } catch (err) {
        return next(err);
    }
}

export async function upsertBomByOnshapeKey(
    req: Request<OnshapeID, unknown, BomBody>,
    res: Response,
    next: NextFunction
) {
    try {
        const id = formID(req.params);
        const delegateReq = req as unknown as Request<{ id: string }, unknown, BomBody>;
        delegateReq.params = { id: id };
        delegateReq.body = {
            ...req.body,
            onshapeID: req.params
        }
        return upsertBomByID(delegateReq, res, next);
    } catch (err) {
        return next(err);
    }
}

/** POST /ids: the Bom records with these ids. */
export const getBomsByIds = makeGetByIds(Bom);
