/**
 * A part's revision: a whole number the server keeps (the user's rules).
 * - It follows ONLY the part's geometry: it changes when a change would make
 *   the G-code made for the part invalid. Name, material, mass, size, price,
 *   comments, the file ticks... never bump it.
 * - A made part starts at 1, and every save whose geometryHash differs from
 *   the stored one adds 1. Only when both exist: the first save with a hash,
 *   or a save from an older extension without one, keeps the number.
 * - Standard parts (Standard Content, marked standard, or with a vendor) have
 *   no revision. A part that stops being standard starts again at 1.
 * - It's set only here: a `revision` in a request body is ignored.
 * COUNTED_FIELDS is the one place to change what counts.
 */
import type { NextFunction, Request, Response } from "express";
import Part from "../models/Part";
import { updatedByOf } from "./upsert";
import { recordEvent, whoOf } from "../services/events";
import { recordAudit } from "../services/audit";

type Rec = Record<string, any>;

/**
 * The fields whose change bumps the revision: only geometryHash, the
 * extension's hash of the part's mass properties (volume, centroid, inertia),
 * which changes only with the part's own geometry. Each is compared only when
 * both the stored and the incoming value exist, as exact text (trimmed).
 */
export const COUNTED_FIELDS = ["geometryHash"] as const;

/** How the revision event names each counted field. */
export const FIELD_LABELS: Record<(typeof COUNTED_FIELDS)[number], string> = { geometryHash: "geometry" };

const present = (value: unknown): value is string => typeof value === "string" && value.trim() !== "";

/** Bought, not made: no revision. */
export const isStandardPart = (part: Rec | null | undefined) =>
    !!part?.isStandardContent || !!part?.markedStandard || (typeof part?.vendor === "string" && part.vendor.trim() !== "");

/** The counted fields the incoming save changes (both values present and different). */
export function changedFields(stored: Rec, incoming: Rec): (typeof COUNTED_FIELDS)[number][] {
    return COUNTED_FIELDS.filter((field) => present(incoming[field]) && present(stored[field])
        && incoming[field].trim() !== stored[field].trim());
}

/**
 * The revision part of a part save's update, from the stored record (null
 * for a new part) and the fields being saved: { $set }, { $inc } or { $unset }.
 * A bump uses $inc, so two saves at the same moment both count.
 */
export function revisionUpdate(stored: Rec | null, incoming: Rec): { $set?: Rec; $inc?: Rec; $unset?: Rec } {
    const after = { ...(stored ?? {}), ...incoming };
    if (isStandardPart(after)) return stored && stored.revision !== undefined ? { $unset: { revision: "" } } : {};
    // New, or coming back from standard: start at 1.
    if (!stored || isStandardPart(stored)) return { $set: { revision: 1 } };
    const changed = changedFields(stored, incoming).length > 0;
    // Saved before revisions existed (none, or an old manual value): it's
    // revision 1, so a change makes it 2.
    if (!Number.isInteger(stored.revision)) return { $set: { revision: changed ? 2 : 1 } };
    return changed ? { $inc: { revision: 1 } } : {};
}

/** Most overwritten manual values one report lists (the counts are always complete). */
const MAX_LISTED = 500;

/**
 * POST /db/part/revisions/init { dryRun } (admin): the one-time start of
 * revisions. Every made part without a whole-number revision gets 1 (old
 * manual values are overwritten, as the user decided); standard parts lose
 * theirs. Parts that already have a number keep it. Running it again changes
 * nothing. A dry run only reports:
 * { dryRun, total, standard, alreadyNumbered, setTo1, standardCleared,
 *   overwrittenCount, overwritten: [{ id, name, old }], updated? }.
 */
export async function initRevisions(req: Request, res: Response, next: NextFunction) {
    try {
        const dryRun = req.body?.dryRun === true;
        const parts = await Part.find({}, { id: 1, name: 1, revision: 1, isStandardContent: 1, markedStandard: 1, vendor: 1 }).lean<Rec[]>();
        const toSet: string[] = [];
        const toClear: string[] = [];
        const overwritten: { id: string; name?: string; old: unknown }[] = [];
        let standard = 0;
        let alreadyNumbered = 0;
        let overwrittenCount = 0;
        for (const part of parts) {
            const has = part.revision !== undefined && part.revision !== null && part.revision !== "";
            if (isStandardPart(part)) {
                standard++;
                if (has) toClear.push(part.id);
            } else if (Number.isInteger(part.revision)) {
                alreadyNumbered++;
            } else {
                toSet.push(part.id);
                if (has) overwrittenCount++;
                if (has && overwritten.length < MAX_LISTED) overwritten.push({ id: part.id, name: part.name, old: part.revision });
            }
        }
        const report = {
            dryRun,
            total: parts.length,
            standard,
            alreadyNumbered,
            setTo1: toSet.length,
            standardCleared: toClear.length,
            overwrittenCount,
            overwritten,
        };
        if (dryRun) return res.status(200).json(report);

        // Only parts still without a number (a publish may have numbered one meanwhile).
        const stillUnnumbered: Record<string, unknown> = {
            id: { $in: toSet },
            $or: [{ revision: { $exists: false } }, { revision: { $not: { $type: "number" } } }],
        };
        const set = toSet.length ? await Part.updateMany(stillUnnumbered, { $set: { revision: 1 } }) : null;
        const cleared = toClear.length ? await Part.updateMany({ id: { $in: toClear } }, { $unset: { revision: "" } }) : null;
        const updated = { setTo1: set?.modifiedCount ?? 0, standardCleared: cleared?.modifiedCount ?? 0 };
        console.log(`[revisions init ${res.locals.requestId}] by ${updatedByOf(req).updatedBy || "unknown"}: set to 1 ${updated.setTo1}, `
            + `cleared on standard parts ${updated.standardCleared}, overwritten manual values ${overwrittenCount}`);
        const who = updatedByOf(req).updatedBy;
        recordAudit(req, res, {
            action: "init", collection: "system", recordName: "Part revisions",
            changes: [{ field: "revision", before: `${overwrittenCount} manual value(s)`, after: `${updated.setTo1} part(s) set to 1, ${updated.standardCleared} standard part(s) cleared` }],
        });
        recordEvent({
            kind: "revisions.init", who,
            message: `${whoOf(who)} started revisions: ${updated.setTo1} part(s) set to 1, ${updated.standardCleared} standard part(s) cleared, ${overwrittenCount} manual value(s) overwritten`,
            details: { ...updated, overwrittenCount },
        });
        return res.status(200).json({ ...report, updated });
    } catch (err) {
        return next(err);
    }
}
