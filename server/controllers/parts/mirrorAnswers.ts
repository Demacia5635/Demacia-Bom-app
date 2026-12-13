/**
 * Answers about mirrored copies of bought parts and kits (panel 6.2's
 * question): is the mirrored copy the same item as the bought original?
 * Shared team-wide, per top assembly. Members only (access.ts default for
 * /db/mirror-answers), counted as a write like /db/suppressed.
 * - GET  /db/mirror-answers?documentID=&elementID=&config=
 *     ->  { answers: [{ kind, mirrored, original, same, by, at }] }
 * - POST /db/mirror-answers { documentID, elementID, config, kind, mirrored, original, same, by? }
 *     ->  { ok: true }. same true/false saves or replaces the answer; null removes it.
 */
import { createHash } from "crypto";
import type { NextFunction, Request, Response } from "express";
import MirrorAnswer from "../../models/MirrorAnswer";
import { updatedByOf } from "../shared/upsert";

const ONSHAPE_ID = /^[0-9a-f]{24}$/;
const CONFIG = /^(?:_c[0-9a-f]{8})?$/;
const KEY = /^[A-Za-z0-9_/,:.-]{1,2000}$/;
const MAX_BY = 100;

const isOnshapeID = (v: unknown): v is string => typeof v === "string" && ONSHAPE_ID.test(v);
const isConfig = (v: unknown): v is string => typeof v === "string" && CONFIG.test(v);
const isKey = (v: unknown): v is string => typeof v === "string" && KEY.test(v);

const badAssembly = (res: Response, fields: string[]) =>
    res.status(400).json({ message: 'documentID and elementID must be Onshape IDs (24-character hex), config "" or "_c" and 8 hex', fields });

/** The fields of the assembly that are wrong. */
function assemblyProblems(documentID: unknown, elementID: unknown, config: unknown): string[] {
    return [
        ...(isOnshapeID(documentID) ? [] : ["documentID"]),
        ...(isOnshapeID(elementID) ? [] : ["elementID"]),
        ...(isConfig(config) ? [] : ["config"]),
    ];
}

interface AnswerRecord {
    kind: "part" | "kit";
    mirrored: string;
    original: string;
    same: boolean;
    by?: string;
    at?: Date;
}

export async function getMirrorAnswers(req: Request, res: Response, next: NextFunction) {
    try {
        const { documentID, elementID } = req.query;
        const config = req.query.config ?? "";
        if (!isOnshapeID(documentID) || !isOnshapeID(elementID) || !isConfig(config)) {
            return badAssembly(res, assemblyProblems(documentID, elementID, config));
        }
        const rows: AnswerRecord[] = await MirrorAnswer.find(
            { documentID, elementID, config },
            { _id: 0, kind: 1, mirrored: 1, original: 1, same: 1, by: 1, at: 1 },
        ).lean();
        const answers = rows
            .map((r) => ({ kind: r.kind, mirrored: r.mirrored, original: r.original, same: r.same, by: r.by ?? "", at: r.at ? new Date(r.at).toISOString() : "" }))
            .sort((a, b) => a.kind.localeCompare(b.kind) || a.original.localeCompare(b.original) || a.mirrored.localeCompare(b.mirrored));
        return res.status(200).json({ answers });
    } catch (err) {
        return next(err);
    }
}

export async function setMirrorAnswer(req: Request, res: Response, next: NextFunction) {
    try {
        const { documentID, elementID, config, kind, mirrored, original, same, by } = req.body ?? {};
        const wrong = assemblyProblems(documentID, elementID, config);
        if (wrong.length) return badAssembly(res, wrong);
        if (kind !== "part" && kind !== "kit") return res.status(400).json({ message: 'kind must be "part" or "kit"', fields: ["kind"] });
        const badKeys = [...(isKey(mirrored) ? [] : ["mirrored"]), ...(isKey(original) ? [] : ["original"])];
        if (badKeys.length)
            return res.status(400).json({ message: "mirrored and original must be 1-2000 characters of letters, digits and _ / , : . -", fields: badKeys });
        if (same !== true && same !== false && same !== null) return res.status(400).json({ message: "same must be true, false or null", fields: ["same"] });
        if (by !== undefined && by !== null && typeof by !== "string") return res.status(400).json({ message: "by must be text", fields: ["by"] });

        // One answer per assembly, kind, mirrored and original (the keys may be long: hashed).
        const _id = createHash("sha256").update(JSON.stringify([documentID, elementID, config, kind, mirrored, original])).digest("hex");
        if (same === null) {
            await MirrorAnswer.deleteOne({ _id });
        } else {
            // On the team's shared account the sent name is the shared Onshape account's: the picked member's name instead.
            const shared = res.locals.user?.actedVia ? res.locals.user : null;
            const who = (shared ? String(shared.name) : typeof by === "string" && by.trim() ? by.trim() : updatedByOf(req).updatedBy ?? "").slice(0, MAX_BY);
            const fields = { documentID, elementID, config, kind, mirrored, original, same, by: who, at: new Date() };
            await MirrorAnswer.updateOne(
                { _id },
                shared ? { $set: { ...fields, actedVia: shared.actedVia } } : { $set: fields, $unset: { actedVia: "" } },
                { upsert: true },
            );
        }
        return res.status(200).json({ ok: true });
    } catch (err) {
        return next(err);
    }
}
