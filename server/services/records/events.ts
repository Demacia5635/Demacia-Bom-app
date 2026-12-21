/**
 * Recording what happened (models/Event.ts), for #/activity and #/revisions.
 * Recording never delays or fails the action: it's written in the background
 * and a failure is only logged.
 *
 * Kinds:
 * - part.create, part.revision (details: { from, to, fields }), part.delete,
 *   part.relink (Onshape gave the part a new ID; details: { from, to } record keys)
 * - part.type, bom.type (the part type changed, #44; details: { from, to })
 * - bom.publish (one per top-level assembly after a publish: details { bomSaves })
 * - workOrder.create, workOrder.save, workOrder.part (details: { partID, fields }),
 *   workOrder.cncGroup (details: { groupID, partIDs })
 * - boms.mergeConfigTwin (details: { from, to, filled, workOrders, filesTrashed })
 * - auth.sharedPick (details: { client }), auth.sharedSwitch (details: { from, to, client }):
 *   a member picked their name on the team's shared account
 * - workOrders.serials (the admin numbered the existing work orders, #50; details: { updated, first, last, alreadyNumbered })
 * - parts.cleanup, drive.organize, drive.fileDelete, revisions.init, admin.locked
 * Part saves that don't change the revision aren't recorded (a publish saves
 * every part; the feed would hold only the last few publishes).
 */
import Event from "../../models/Event";
import { actedViaNow } from "./requestContext";

interface EventInput {
    kind: string;
    who?: string;
    record?: { kind: "part" | "bom" | "workOrder"; id: string; name?: string };
    message: string;
    details?: Record<string, unknown>;
    /** "shared account" when done on the team's shared account; else the request's (requestContext). */
    actedVia?: string;
}

/** Records an event in the background. */
export function recordEvent(event: EventInput): void {
    const actedVia = event.actedVia ?? actedViaNow();
    Event.create({ ...event, who: event.who || undefined, actedVia: actedVia || undefined }).catch((err: any) =>
        console.error(`[events] couldn't record ${event.kind}:`, err?.message ?? err));
}

/** "Dana" or "Someone", for messages. */
export const whoOf = (who?: string) => (who && who.trim()) || "Someone";
