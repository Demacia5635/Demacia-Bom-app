/**
 * POST /api/admin/workorders/serials (admin: x-admin-secret): numbers the
 * existing work orders, oldest first (#50, services/records/workOrderSerials.ts).
 * A dry run unless the body is { apply: true }. Safe to run again: only work
 * orders still without a number are numbered. New work orders are refused
 * (503 SERIALS_NOT_READY) until a real run has finished.
 */
import type { NextFunction, Request, Response } from "express";
import { numberExisting } from "../../services/records/workOrderSerials";
import { recordEvent, whoOf } from "../../services/records/events";
import { recordAudit } from "../../services/records/audit";
import { updatedByOf } from "../shared/upsert";

export async function numberWorkOrders(req: Request, res: Response, next: NextFunction) {
    try {
        const raw = req.body?.apply;
        if (raw !== undefined && typeof raw !== "boolean") return res.status(400).json({ message: "apply must be true or false", fields: ["apply"] });
        const apply = raw === true;
        const plan = await numberExisting(apply);
        if (!apply) return res.status(200).json(plan);
        const who = updatedByOf(req).updatedBy;
        console.log(`[work-order serials ${res.locals.requestId}] by ${who || "unknown"}: numbered ${plan.updated} work order(s)${plan.toNumber ? ` (${plan.first}-${plan.last})` : ""}; ${plan.alreadyNumbered} had one`);
        if (plan.toNumber) {
            recordAudit(req, res, {
                action: "repair", collection: "system", recordName: "Work-order serial numbers",
                changes: plan.orders.slice(0, 200).map((wo) => ({ field: `${wo.id}.serialNumber`, before: null, after: wo.serialNumber })),
            });
            recordEvent({
                kind: "workOrders.serials", who,
                message: `${whoOf(who)} numbered ${plan.updated} work order(s): ${plan.first}-${plan.last}`,
                details: { updated: plan.updated, first: plan.first, last: plan.last, alreadyNumbered: plan.alreadyNumbered },
            });
        }
        return res.status(200).json(plan);
    } catch (err) {
        return next(err);
    }
}
