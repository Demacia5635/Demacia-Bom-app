/**
 * Suppressed Part Studio parts (extension 6.1.1): helper parts the team marks
 * so the panel shows no errors for them, shared team-wide. Members only
 * (access.ts default for /db/suppressed).
 * - GET  /db/suppressed?documentID=&elementID=  ->  { partIDs }
 * - POST /db/suppressed { documentID, elementID, partID, suppressed, by? }  ->  { ok: true }
 *   suppressed true: saved (again: unchanged but `by` / `at`); false: removed. Idempotent.
 */
import type { NextFunction, Request, Response } from "express";
import SuppressedPart from "../../models/SuppressedPart";
import { updatedByOf } from "../shared/upsert";

const ONSHAPE_ID = /^[0-9a-f]{24}$/;
const MAX_PART_ID = 300;
const MAX_BY = 100;

const isOnshapeID = (v: unknown): v is string => typeof v === "string" && ONSHAPE_ID.test(v);

export async function getSuppressedParts(req: Request, res: Response, next: NextFunction) {
    try {
        const { documentID, elementID } = req.query;
        if (!isOnshapeID(documentID) || !isOnshapeID(elementID))
            return res.status(400).json({ message: "documentID and elementID must be Onshape IDs (24-character hex)", fields: ["documentID", "elementID"] });
        const rows = await SuppressedPart.find({ documentID, elementID }, { _id: 0, partID: 1 }).lean<{ partID: string }[]>();
        return res.status(200).json({ partIDs: rows.map((r) => r.partID).sort() });
    } catch (err) {
        return next(err);
    }
}

export async function setSuppressedPart(req: Request, res: Response, next: NextFunction) {
    try {
        const { documentID, elementID, partID, suppressed, by } = req.body ?? {};
        if (!isOnshapeID(documentID) || !isOnshapeID(elementID))
            return res.status(400).json({ message: "documentID and elementID must be Onshape IDs (24-character hex)", fields: ["documentID", "elementID"] });
        if (typeof partID !== "string" || partID === "" || partID.length > MAX_PART_ID)
            return res.status(400).json({ message: `partID must be 1-${MAX_PART_ID} characters`, fields: ["partID"] });
        if (typeof suppressed !== "boolean") return res.status(400).json({ message: "suppressed must be true or false", fields: ["suppressed"] });
        if (by !== undefined && by !== null && typeof by !== "string")
            return res.status(400).json({ message: "by must be text", fields: ["by"] });
        const _id = `${documentID}_${elementID}_${partID}`;
        if (!suppressed) {
            await SuppressedPart.deleteOne({ _id });
        } else {
            // On the team's shared account the sent name is the shared Onshape account's: the picked member's name instead.
            const shared = res.locals.user?.actedVia ? res.locals.user : null;
            const who = (shared ? String(shared.name) : typeof by === "string" && by.trim() ? by.trim() : updatedByOf(req).updatedBy ?? "").slice(0, MAX_BY);
            await SuppressedPart.updateOne(
                { _id },
                shared
                    ? { $set: { documentID, elementID, partID, by: who, at: new Date(), actedVia: shared.actedVia } }
                    : { $set: { documentID, elementID, partID, by: who, at: new Date() }, $unset: { actedVia: "" } },
                { upsert: true },
            );
        }
        return res.status(200).json({ ok: true });
    } catch (err) {
        return next(err);
    }
}
