/**
 * Shared helpers for the POST /id/:id upsert routes (parts, BOMs, work orders).
 */
import type { Request } from "express";
import type { Model } from "mongoose";

/** Keys that could reach an object's prototype (security review L2). */
const PROTOTYPE_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * Fields the server owns: never taken from a request body. deletion: a work
 * order's soft delete, changed only by DELETE and /admin/deletes (M4).
 * catalogKey: a part's identity, worked out from its catalog number.
 */
const SERVER_OWNED = new Set(["_id", "__v", "id", "createdAt", "updatedAt", "updatedBy", "revision", "deletion", "catalogKey", "serialNumber"]);

/**
 * The request body as plain field values for a `$set`. Mongoose already drops
 * fields the schema doesn't know, but not:
 * - keys starting with "$": passed straight into the update, they run as
 *   MongoDB operators ({"$unset": ...}, {"$rename": ...});
 * - dotted keys ("parts.0.partID"), which write inside nested documents;
 * - server-owned fields (ids and timestamps);
 * - at any depth (inside onshapeID, parts[], ...): __proto__ / constructor /
 *   prototype keys, which reach an object's prototype (security review H6:
 *   mongoose below 9.11.4 followed them while setting and merging), and keys
 *   starting with "$".
 */
export function cleanUpdateBody(body: unknown): Record<string, unknown> {
    if (!body || typeof body !== "object" || Array.isArray(body)) return {};
    const clean: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(body)) {
        if (key.startsWith("$") || key.includes(".") || SERVER_OWNED.has(key) || PROTOTYPE_KEYS.has(key)) continue;
        clean[key] = cleanNested(value, 0);
    }
    return clean;
}

/** Deepest nesting copied from a body; anything deeper is dropped. */
const MAX_DEPTH = 20;

/** A nested value without prototype keys or "$" keys, as plain objects and arrays. */
function cleanNested(value: unknown, depth: number): unknown {
    if (!value || typeof value !== "object") return value;
    if (depth >= MAX_DEPTH) return undefined;
    if (Array.isArray(value)) return value.map((item) => cleanNested(item, depth + 1));
    const clean: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
        if (PROTOTYPE_KEYS.has(key) || key.startsWith("$")) continue;
        clean[key] = cleanNested(item, depth + 1);
    }
    return clean;
}

/**
 * Who made this change, from the X-Updated-By header: the Onshape user name
 * (extension) or "website", URL-encoded (encodeURIComponent), since header
 * values can't carry Hebrew. { updatedBy } to spread into a $set, or {} when
 * the header is missing (the saved value stays). The header isn't checked
 * against anything, so this is a convenience, not an audit trail.
 */
export function updatedByOf(req: Request): { updatedBy?: string } {
    // Signed in on the website: the name from the team list, whatever the header says.
    const user = req.res?.locals.user;
    if (user?.name) return { updatedBy: String(user.name).slice(0, 100) };
    const raw = req.get("X-Updated-By");
    if (!raw) return {};
    let decoded = raw;
    try {
        decoded = decodeURIComponent(raw);
    } catch {
        // Not URL-encoded: use it as sent.
    }
    // Control characters are removed on purpose (a header can carry them).
    // oxlint-disable-next-line no-control-regex
    const value = decoded.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 100);
    return value ? { updatedBy: value } : {};
}

/** MongoDB's duplicate-key error. */
export function isDuplicateKeyError(err: unknown): boolean {
    return (err as { code?: number } | null)?.code === 11000;
}

/**
 * Runs an upsert, retrying once on a duplicate-key error. Two first-time saves
 * of the same id at the same moment can both try to insert; the loser fails
 * with E11000, and on retry it finds the record and updates it.
 */
async function upsertWithRetry<T>(run: () => Promise<T>): Promise<T> {
    try {
        return await run();
    } catch (err) {
        if (!isDuplicateKeyError(err)) throw err;
        return await run();
    }
}

/**
 * Upserts the record with this id and says whether this request created it.
 * That comes from the same write (MongoDB's updatedExisting), so two
 * first-time saves can't both answer 201, as a findOne beforehand allowed.
 */
export async function upsertByID(
    model: Model<any>,
    id: string,
    update: Record<string, unknown>,
): Promise<{ doc: unknown; created: boolean }> {
    const result = await upsertWithRetry(() => model.findOneAndUpdate(
        { id },
        update,
        {
            returnDocument: "after",
            upsert: true,
            runValidators: true,
            setDefaultsOnInsert: true,
            includeResultMetadata: true,
        },
    ));
    return { doc: result.value, created: !result.lastErrorObject?.updatedExisting };
}
