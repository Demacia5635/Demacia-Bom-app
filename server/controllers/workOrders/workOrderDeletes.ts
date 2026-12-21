/**
 * Soft delete of work orders (security review M4, the user's design).
 * - A member's DELETE hides the work order and asks the admin: deletion
 *   state "pending".
 * - The admin accepts (state "deleted", kept 30 days for a restore, then
 *   MongoDB removes it by the TTL index on deletion.purgeAt) or denies
 *   (deletion removed: the order is back). Deny on a "deleted" order restores it.
 * - The admin's own DELETE skips the queue: straight to "deleted".
 * Hidden orders (any `deletion`) are left out of every list and count
 * (LIVE_ORDERS); GET /id/:id still returns them, with `deletion`, for the
 * page's banner. Writes to them answer 409 WORK_ORDER_DELETED.
 */
import type { NextFunction, Request, Response } from "express";
import WorkOrder from "../../models/WorkOrder";
import { plainRecord, recordAudit } from "../../services/records/audit";
import { recordEvent, whoOf } from "../../services/records/events";
import { updatedByOf } from "../shared/upsert";
import { loadOrderLines, summariesOf } from "./workOrderSummary";
import { workOrderLabel } from "../../lib/workOrderLabel";

/** How long an accepted deletion can still be restored. */
const PURGE_DAYS = 30;
const DAY_MS = 86_400_000;

type Rec = Record<string, any>;

const isAdminSession = (res: Response) => res.locals.user?.role === "admin";
/** Who decided on the admin routes: the admin's name, or "admin" with the admin secret. */
const adminName = (req: Request) => updatedByOf(req).updatedBy || "admin";
const nameOf = (order: Rec | null | undefined, id: string) => workOrderLabel(order, id);

/** The deletion as sent to the website: dates as ISO text. */
function deletionReply(deletion: Rec | undefined | null) {
    if (!deletion) return undefined;
    const iso = (d: unknown) => (d ? new Date(d as string).toISOString() : undefined);
    return {
        state: deletion.state,
        requestedAt: iso(deletion.requestedAt),
        requestedBy: deletion.requestedBy ?? "",
        ...(deletion.decidedAt ? { decidedAt: iso(deletion.decidedAt), decidedBy: deletion.decidedBy ?? "" } : {}),
        ...(deletion.purgeAt ? { purgeAt: iso(deletion.purgeAt) } : {}),
    };
}

/** 409 for a write to a hidden work order. */
export function hiddenOrderReply(res: Response, order: Rec) {
    return res.status(409).json({
        code: "WORK_ORDER_DELETED",
        message: order.deletion?.state === "pending"
            ? "This work order is waiting for the admin to approve its deletion, so it can't be changed."
            : "This work order was deleted, so it can't be changed.",
        deletion: deletionReply(order.deletion),
    });
}

/** Before the per-part and CNC-group writes: refuses a hidden work order. */
export async function refuseHiddenOrder(req: Request<{ id: string }>, res: Response, next: NextFunction) {
    try {
        const order = await WorkOrder.findOne({ id: req.params.id }, { deletion: 1 }).lean<Rec>();
        if (order?.deletion) return hiddenOrderReply(res, order);
        return next();
    } catch (err) {
        return next(err);
    }
}

function audit(req: Request, res: Response, action: string, order: Rec, before: Rec | null, after: Rec | null) {
    recordAudit(req, res, {
        action, collection: "workOrder", recordId: order.id, recordName: nameOf(order, order.id),
        ...(before === null && after === null ? { changes: [] } : { before, after }),
    });
}

function event(kind: string, who: string | undefined, order: Rec, message: string) {
    recordEvent({ kind: `workOrder.${kind}`, who, record: { kind: "workOrder", id: order.id, name: nameOf(order, order.id) }, message });
}

const dateText = (d: Date) => d.toISOString().slice(0, 10);

/**
 * DELETE /api/db/workOrder/id/:id: a member's request (pending), or the
 * admin's delete (deleted, restorable for PURGE_DAYS). 202 { id, deletion }.
 */
export async function deleteWorkOrderByID(req: Request<{ id: string }>, res: Response, next: NextFunction) {
    try {
        const id = req.params.id;
        const now = new Date();
        const who = updatedByOf(req).updatedBy ?? "";
        const admin = isAdminSession(res);
        const deletion = {
            state: admin ? "deleted" : "pending",
            requestedAt: now,
            requestedBy: who,
            ...(admin ? { decidedAt: now, decidedBy: who || "admin", purgeAt: new Date(now.getTime() + PURGE_DAYS * DAY_MS) } : {}),
        };
        // Only an order that isn't hidden yet: pressing Delete again changes nothing.
        const before = await WorkOrder.findOneAndUpdate({ id, deletion: { $exists: false } }, { $set: { deletion } }, { returnDocument: "before" }).lean<Rec>();
        if (!before) {
            const existing = await WorkOrder.findOne({ id }, { id: 1, deletion: 1 }).lean<Rec>();
            if (!existing) return res.status(404).json({ message: `Work order ${id} not found` });
            return res.status(202).json({ id, deletion: deletionReply(existing.deletion) });
        }
        const order = plainRecord(before) as Rec;
        // The whole order goes into the audit log, as a delete always did.
        recordAudit(req, res, { action: "deleteRequest", collection: "workOrder", recordId: id, recordName: nameOf(order, id), before: order, after: null });
        if (admin) {
            audit(req, res, "deleteAccept", order, null, null);
            event("deleteAccept", who, order, `${whoOf(who)} deleted work order ${nameOf(order, id)} (kept until ${dateText(deletion.purgeAt!)})`);
        } else {
            event("deleteRequest", who, order, `${whoOf(who)} asked to delete work order ${nameOf(order, id)}`);
        }
        return res.status(202).json({ id, deletion: deletionReply(deletion) });
    } catch (err) {
        return next(err);
    }
}

/** GET /api/admin/deletes?state=pending|deleted: newest request first, as /summary items plus deletion. */
export async function listDeletes(req: Request, res: Response, next: NextFunction) {
    try {
        const state = req.query.state ?? "pending";
        if (state !== "pending" && state !== "deleted")
            return res.status(400).json({ message: "state must be pending or deleted", fields: ["state"] });
        const orders = await loadOrderLines({ "deletion.state": state });
        const items = summariesOf(orders).map((summary, i) => ({ ...summary, deletion: deletionReply(orders[i].wo.deletion) }));
        items.sort((a, b) => String(b.deletion?.requestedAt ?? "").localeCompare(String(a.deletion?.requestedAt ?? "")));
        return res.status(200).json({ items });
    } catch (err) {
        return next(err);
    }
}

/** POST /api/admin/deletes/:id/accept: pending -> deleted (restorable for PURGE_DAYS). */
export async function acceptDelete(req: Request<{ id: string }>, res: Response, next: NextFunction) {
    try {
        const id = req.params.id;
        const now = new Date();
        const who = adminName(req);
        const purgeAt = new Date(now.getTime() + PURGE_DAYS * DAY_MS);
        const after = await WorkOrder.findOneAndUpdate(
            { id, "deletion.state": "pending" },
            { $set: { "deletion.state": "deleted", "deletion.decidedAt": now, "deletion.decidedBy": who, "deletion.purgeAt": purgeAt } },
            { returnDocument: "after" },
        ).lean<Rec>();
        if (!after) {
            const existing = await WorkOrder.findOne({ id }, { id: 1, deletion: 1 }).lean<Rec>();
            if (existing?.deletion?.state === "deleted") return res.status(200).json({ id, deletion: deletionReply(existing.deletion) });
            return res.status(404).json({ message: `No deletion request for work order ${id}` });
        }
        audit(req, res, "deleteAccept", after, null, null);
        event("deleteAccept", who, after, `${whoOf(who)} deleted work order ${nameOf(after, id)} (kept until ${dateText(purgeAt)})`);
        return res.status(200).json({ id, deletion: deletionReply(after.deletion) });
    } catch (err) {
        return next(err);
    }
}

/** POST /api/admin/deletes/:id/deny: a pending order is kept, a deleted one restored. */
export async function denyDelete(req: Request<{ id: string }>, res: Response, next: NextFunction) {
    try {
        const id = req.params.id;
        const who = adminName(req);
        const before = await WorkOrder.findOneAndUpdate(
            { id, deletion: { $exists: true } },
            { $unset: { deletion: "" } },
            { returnDocument: "before" },
        ).lean<Rec>();
        if (!before) return res.status(404).json({ message: `Work order ${id} isn't deleted or waiting for deletion` });
        const restored = before.deletion?.state === "deleted";
        audit(req, res, restored ? "restore" : "deleteDeny", before, null, null);
        event(restored ? "restore" : "deleteDeny", who, before,
            restored ? `${whoOf(who)} restored work order ${nameOf(before, id)}` : `${whoOf(who)} kept work order ${nameOf(before, id)} (deletion denied)`);
        return res.status(200).json({ id, restored: true });
    } catch (err) {
        return next(err);
    }
}

/** For GET /api/admin/status: deletions waiting for the admin. */
export const pendingDeleteCount = () => WorkOrder.countDocuments({ "deletion.state": "pending" });
