/**
 * The audit log (models/AuditEntry.ts): who changed what, field by field.
 * Recording never delays or fails the write: it's inserted in the background
 * and a failure is only logged. A save that changes nothing isn't recorded (a
 * publish re-saves every item).
 */
import type { Request, Response } from "express";
import AuditEntry from "../../models/AuditEntry";
import { isExtensionOrigin } from "../../middleware/access";
import { updatedByOf } from "../../controllers/shared/upsert";
import { actedViaNow } from "./requestContext";

type Rec = Record<string, any>;
interface Change { field: string; before: unknown; after: unknown }

/** Never diffed: the server's own bookkeeping. */
const IGNORED = new Set(["_id", "__v", "updatedAt", "createdAt", "updatedBy", "filesModelVersion", "stlUnits", "catalogKey", "publishedAt", "revisionAt"]);
/** Drive file IDs: a re-export changes them for a whole Part Studio, so they're one line without the IDs. */
const FILE_FIELDS: Record<string, string> = { avatarID: "image", driveFileId: "image", stlLink: "stl", parasolidLink: "parasolid" };
const MAX_TEXT = 300;

/** A value as stored in the log: short, plain JSON. */
function short(value: unknown): unknown {
    if (value === undefined || value === null || value === "") return null;
    if (typeof value === "string") return value.length > MAX_TEXT ? `${value.slice(0, MAX_TEXT)}…` : value;
    if (typeof value === "number" || typeof value === "boolean") return value;
    if (value instanceof Date) return value.toISOString();
    const text = JSON.stringify(value);
    return text.length > MAX_TEXT ? `${text.slice(0, MAX_TEXT)}…` : JSON.parse(text);
}
const same = (a: unknown, b: unknown) => JSON.stringify(short(a)) === JSON.stringify(short(b));

/** An item list (BOM parts / sub-assemblies) as added / removed / quantity changes, not two full copies. */
function listChange(field: string, key: string, before: Rec[] = [], after: Rec[] = []): Change | null {
    const qty = (list: Rec[]) => new Map(list.map((item) => [String(item?.[key]), item?.quantity ?? 1]));
    const was = qty(before);
    const now = qty(after);
    const added = [...now.keys()].filter((id) => !was.has(id));
    const removed = [...was.keys()].filter((id) => !now.has(id));
    const quantity = [...now.keys()].filter((id) => was.has(id) && was.get(id) !== now.get(id))
        .map((id) => `${id}: ${was.get(id)} → ${now.get(id)}`);
    if (!added.length && !removed.length && !quantity.length) return null;
    return { field, before: removed.length ? { removed: removed.slice(0, 50) } : null, after: short({ ...(added.length ? { added } : {}), ...(quantity.length ? { quantity } : {}) }) };
}

/** A work order's lines as the lines added, removed, or changed (field by field). */
function linesChange(before: Rec[] = [], after: Rec[] = []): Change[] {
    const byID = (list: Rec[]) => new Map(list.map((l) => [String(l?.partID), l]));
    const was = byID(before);
    const now = byID(after);
    const changes: Change[] = [];
    for (const [id, line] of now) {
        const old = was.get(id);
        if (!old) {
            changes.push({ field: `parts[${id}]`, before: null, after: "added" });
            continue;
        }
        for (const field of new Set([...Object.keys(old), ...Object.keys(line)])) {
            if (IGNORED.has(field) || field === "partID") continue;
            if (!same(old[field], line[field])) changes.push({ field: `parts[${id}].${field}`, before: short(old[field]), after: short(line[field]) });
        }
    }
    for (const id of was.keys()) if (!now.has(id)) changes.push({ field: `parts[${id}]`, before: "listed", after: null });
    return changes;
}

/** The fields that differ between two versions of a record (null = didn't exist). */
export function diffRecords(before: Rec | null, after: Rec | null): Change[] {
    const b = before ?? {};
    const a = after ?? {};
    const changes: Change[] = [];
    const filesChanged = new Set<string>();
    for (const field of new Set([...Object.keys(b), ...Object.keys(a)])) {
        if (IGNORED.has(field)) continue;
        if (field in FILE_FIELDS) {
            if (!same(b[field], a[field])) filesChanged.add(FILE_FIELDS[field]);
            continue;
        }
        if (field === "parts" && (Array.isArray(b.parts) || Array.isArray(a.parts))) {
            const looksLikeWorkOrder = [...(b.parts ?? []), ...(a.parts ?? [])].some((l: Rec) => "statusCode" in (l ?? {}) || "Priority" in (l ?? {}));
            if (looksLikeWorkOrder) changes.push(...linesChange(b.parts, a.parts));
            else {
                const change = listChange("parts", "partID", b.parts, a.parts);
                if (change) changes.push(change);
            }
            continue;
        }
        if (field === "subAssemblies") {
            const change = listChange("subAssemblies", "bomID", b.subAssemblies, a.subAssemblies);
            if (change) changes.push(change);
            continue;
        }
        if (!same(b[field], a[field])) changes.push({ field, before: short(b[field]), after: short(a[field]) });
    }
    if (filesChanged.size) changes.push({ field: "files", before: null, after: `re-exported (${[...filesChanged].join(", ")})` });
    return changes;
}

/** How a request came in. */
export function viaOf(req: Request, res: Response): string {
    if (res.locals.user) return res.locals.user.client === "extension" ? "extension (signed in)" : "website";
    if (isExtensionOrigin(req.get("Origin"))) return "extension";
    if (req.get("x-admin-secret")) return "admin-secret";
    // No Origin gets the extension's rights too (Firefox), but could be a script.
    if (!req.get("Origin")) return "extension or script (no Origin)";
    return "script";
}

interface AuditInput {
    action: string;
    collection: "part" | "bom" | "workOrder" | "driveFile" | "productionFile" | "system";
    recordId?: string;
    recordName?: string;
    /** The record before and after: changes are worked out from them. */
    before?: Rec | null;
    after?: Rec | null;
    /** Or given directly (e.g. a Drive upload, an admin repair). */
    changes?: Change[];
}

/** Records one write in the background. An update that changed nothing isn't recorded. */
export function recordAudit(req: Request, res: Response, entry: AuditInput): void {
    writeAudit({ who: updatedByOf(req).updatedBy || "", via: viaOf(req, res), requestId: res.locals.requestId }, entry);
}

/** The same, for writes without a request (e.g. the cleanup after a publish). */
export function writeAudit(meta: { who: string; via: string; requestId?: string }, entry: AuditInput): void {
    const changes = entry.changes ?? diffRecords(entry.before ?? null, entry.after ?? null);
    if (entry.action === "update" && changes.length === 0) return;
    const actedVia = actedViaNow();
    AuditEntry.create({
        ...meta,
        // Done on the team's shared account (the member picked their name there).
        ...(actedVia ? { actedVia } : {}),
        action: entry.action,
        collection: entry.collection,
        recordId: entry.recordId,
        recordName: entry.recordName,
        changes,
    }).catch((err: any) => console.error(`[audit] couldn't record ${entry.action} ${entry.collection}:`, err?.message ?? err));
}

/** A mongoose document or plain object as a plain object (for diffing). */
export const plainRecord = (doc: unknown): Rec | null => {
    if (!doc) return null;
    const value = typeof (doc as Rec).toObject === "function" ? (doc as Rec).toObject() : doc;
    return JSON.parse(JSON.stringify(value));
};
