import { randomUUID } from "crypto";
import { NextFunction, Request, Response } from "express";
import WorkOrder from "../models/WorkOrder";
import Part from "../models/Part";
import { cleanUpdateBody, updatedByOf, upsertByID } from "./upsert";
import { makeListAll } from "./listAll";
import { recordEvent, whoOf } from "../services/events";
import { creationSnapshot } from "./workOrderSummary";
import { diffRecords, plainRecord, recordAudit } from "../services/audit";

interface SubPartBody {
  partID: string;
  quantityTotal?: number;
  quantityMade?: number;
  statusCode?: number | string;
  Priority?: string;
  manufacturingMethod?: string;
  productionGCOwner?: string;
  productionMakingOwner?: string;
  comments?: string;
  links?: string;                 // Added Links interface field
  approxArrivalDate?: string;     // Added Arrival Date interface field
  lastUpdate?: Date;
  firstAdded?: Date;
}

interface WorkOrderBody {
  name?: string;
  bomID?: string;
  workOrderOwner?: string;
  description?: string;

  parts?: SubPartBody[];

  comments?: string;
  workOrderCreated?: Date;
}

/**
 * GET /all: every work order, oldest first (IDs are UUIDs now, so they don't
 * follow creation order; older documents without createdAt come first), or
 * one page of them (see makeListAll). ?bomID= keeps only the work orders
 * of that assembly.
 */
export const getAllWorkOrders = makeListAll(WorkOrder, { createdAt: 1, id: 1 }, ["name", "description", "workOrderOwner", "id"], ["bomID"]);

export async function getWorkOrderByID(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = req.params.id;
    const workOrder = await WorkOrder.findOne({ id: id });
    if (!workOrder)
      return res.status(404).json({ message: `Work Order ${id} not found` });
    return res.status(200).json(workOrder);
  } catch (err) {
    return next(err);
  }
}

/**
 * One entry per partID (the first one wins): per-part edits change only the
 * first match, so a duplicate would drift out of sync.
 */
function uniqueParts(parts: unknown): unknown {
  if (!Array.isArray(parts)) return parts; // The schema rejects it.
  const seen = new Set<unknown>();
  return parts.filter((part) => {
    const partID = (part as SubPartBody | null)?.partID;
    if (partID === undefined) return true;
    if (seen.has(partID)) return false;
    seen.add(partID);
    return true;
  });
}

export async function upsertWorkOrderByID(
  req: Request<{ id: string }, unknown, WorkOrderBody>,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = req.params.id;
    // `parts` is written only when the work order is created. Afterwards each
    // part changes through POST /id/:id/part, so a whole-work-order save
    // (sent with an older copy of the parts) can't undo other people's
    // per-part edits. $setOnInsert keeps this atomic.
    // cncGroups are written only by POST /id/:id/cncGroup, so a save sent with
    // an older copy can't undo someone's merge.
    const { parts, cncGroups: _ignored, ...fields } = cleanUpdateBody(req.body);
    const update: Record<string, unknown> = { $set: { ...fields, ...updatedByOf(req), id: id } };
    if (parts !== undefined) {
      // A new work order also records each part's revision and quantity now
      // (#/stale); worked out only when it doesn't exist yet.
      let entries = uniqueParts(parts);
      if (Array.isArray(entries) && !(await WorkOrder.exists({ id }))) {
        const bomID = typeof fields.bomID === "string" ? fields.bomID : undefined;
        const ids = entries.map((p: any) => p?.partID).filter((p: unknown): p is string => typeof p === "string");
        const snapshot = await creationSnapshot(bomID, ids);
        entries = entries.map((p: any) => {
          const { revisionAtCreation: _r, quantityAtCreation: _q, ...rest } = p ?? {};
          return { ...rest, ...(snapshot.get(p?.partID) ?? {}) };
        });
      }
      update.$setOnInsert = { parts: entries };
    }

    const before = await WorkOrder.findOne({ id }).lean<Record<string, any>>();
    const { doc: workOrder, created } = await upsertByID(WorkOrder, id, update);
    recordAudit(req, res, {
      action: created ? "create" : "update", collection: "workOrder", recordId: id,
      recordName: (workOrder as Record<string, any> | null)?.name, before, after: plainRecord(workOrder),
    });

    const who = updatedByOf(req).updatedBy;
    const name = (workOrder as Record<string, any> | null)?.name || id;
    recordEvent({
      kind: created ? "workOrder.create" : "workOrder.save", who, record: { kind: "workOrder", id, name },
      message: `${whoOf(who)} ${created ? "created" : "saved"} work order ${name}`,
    });
    return res.status(created ? 201 : 200).json(workOrder);
  } catch (err) {
    return next(err);
  }
}

/** How a work-order line's fields read in the activity feed. */
const FIELD_LABELS: Record<string, string> = {
  statusCode: "status",
  Priority: "priority",
  manufacturingMethod: "method",
  productionGCOwner: "G-code owner",
  productionMakingOwner: "maker",
  comments: "comments",
  links: "links",
  approxArrivalDate: "arrival date",
  quantityMade: "quantity made",
};

/** Per-part fields the work-order table may change (the rest come from the BOM). */
const EDITABLE_PART_FIELDS = [
  "statusCode",
  "Priority",
  "manufacturingMethod",
  "productionGCOwner",
  "productionMakingOwner",
  "comments",
  "links",
  "approxArrivalDate",
  "quantityMade",
] as const;

/**
 * Updates one part of a work order: body { partID, changes: {field: value} }.
 * Only that part's given fields (and its updatedAt) are written, so people
 * editing different parts of the same work order don't overwrite each other.
 * A part the work order doesn't list yet is added. Answers with that part.
 */
export async function updateWorkOrderPart(
  req: Request<{ id: string }, unknown, { partID?: string; changes?: Record<string, unknown> }>,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = req.params.id;
    const partID = typeof req.body?.partID === "string" ? req.body.partID : "";
    if (!partID) return res.status(400).json({ message: "partID is required", fields: ["partID"] });

    const given: unknown = req.body?.changes;
    if (typeof given !== "object" || given === null || Array.isArray(given))
      return res.status(400).json({ message: "changes must be an object of field: value", fields: ["changes"] });
    const changes: Record<string, unknown> = {};
    for (const field of EDITABLE_PART_FIELDS) {
      if (Object.hasOwn(given, field)) changes[field] = (given as Record<string, unknown>)[field];
    }
    if (Object.keys(changes).length === 0) return res.status(400).json({ message: "No editable fields in changes", fields: ["changes"] });

    // The line before the change, for the audit log.
    const beforeOrder = await WorkOrder.findOne({ id }, { name: 1, parts: { $elemMatch: { partID } } }).lean<Record<string, any>>();
    const now = new Date();
    const by = updatedByOf(req);
    const set = Object.fromEntries(Object.entries({ ...changes, ...by }).map(([k, v]) => [`parts.$.${k}`, v]));
    let result = await WorkOrder.findOneAndUpdate(
      { id, "parts.partID": partID },
      { $set: { ...set, ...by, "parts.$.updatedAt": now } },
      { returnDocument: "after", runValidators: true },
    );

    if (!result) {
      // The part isn't in the work order yet (or the work order doesn't exist).
      result = await WorkOrder.findOneAndUpdate(
        { id, "parts.partID": { $ne: partID } },
        { $push: { parts: { partID, ...changes, ...by, createdAt: now, updatedAt: now } }, $set: by },
        { returnDocument: "after", runValidators: true },
      );
      if (!result) {
        const exists = await WorkOrder.exists({ id });
        if (!exists) return res.status(404).json({ message: `Work order ${id} not found` });
        // Added by a simultaneous request: retry the update.
        return updateWorkOrderPart(req, res, next);
      }
    }

    const part = (result.parts as unknown as { partID: string }[]).find((p) => p.partID === partID);
    const woName = (result as Record<string, any>).name || id;
    recordAudit(req, res, {
      action: "update", collection: "workOrder", recordId: id, recordName: woName,
      changes: diffRecords(beforeOrder?.parts?.[0] ?? null, plainRecord(part))
        .filter((c) => c.field !== "partID")
        .map((c) => ({ ...c, field: `parts[${partID}].${c.field}` })),
    });
    // #/activity: a readable line (field labels, the part's name and catalog
    // number, from -> to); the page can also format it from the details.
    const partRecord = await Part.findOne({ id: partID }, { name: 1, catalogNumber: 1 }).lean<Record<string, any>>();
    const before = beforeOrder?.parts?.[0] ?? {};
    const fieldChanges = Object.keys(changes).map((field) => ({ field, label: FIELD_LABELS[field] ?? field, from: before[field] ?? null, to: changes[field] ?? null }));
    const partLabel = [partRecord?.catalogNumber, partRecord?.name].filter(Boolean).join(" ") || partID;
    recordEvent({
      kind: "workOrder.part", who: by.updatedBy, record: { kind: "workOrder", id, name: woName },
      message: `${whoOf(by.updatedBy)} changed ${partLabel} in work order ${woName}: `
        + fieldChanges.map((c) => `${c.label} ${c.from ?? "–"} → ${c.to ?? "–"}`).join(", "),
      details: { partID, fields: Object.keys(changes), partName: partRecord?.name, catalogNumber: partRecord?.catalogNumber, changes: fieldChanges },
    });
    return res.status(200).json(part ?? null);
  } catch (err) {
    return next(err);
  }
}

export async function deleteWorkOrderByID(
  req: Request<{ id: string }>,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = req.params.id;
    const deleted = await WorkOrder.findOneAndDelete({ id: id });

    if (!deleted)
      return res.status(404).json({ message: `Work order ${id} not found` });
    recordAudit(req, res, { action: "delete", collection: "workOrder", recordId: id, recordName: (deleted as Record<string, any>).name, before: plainRecord(deleted), after: null });
    return res.status(204).json();
  } catch (err) {
    return next(err);
  }
}
const GROUP_ID = /^[A-Za-z0-9_-]{1,64}$/;
// Size caps: this route writes with the native driver, so no schema checks it.
const MAX_GROUP_PARTS = 500;
const MAX_PART_ID_LENGTH = 200;
const MAX_LINKS_LENGTH = 4000;

/**
 * Creates, changes or dissolves one CNC group of a work order:
 * body { groupID?, partIDs: string[], links?: string }.
 * - No groupID: a new group (the server makes its ID).
 * - partIDs: the group's parts. Left out (with a groupID) = unchanged, e.g.
 *   when only the links change. They leave any other group; a group left
 *   with fewer than 2 parts is removed, so an empty list dissolves it.
 *   A part parts[] doesn't list yet (added to the BOM after the work order
 *   was made) is added to it with the defaults, like the per-part route does.
 * - links: the shared G-code link(s); left out = unchanged ("" for a new group).
 * One atomic update, so people merging at the same time don't overwrite each
 * other. Answers with the work order's groups.
 */
export async function updateCncGroup(
  req: Request<{ id: string }, unknown, { groupID?: unknown; partIDs?: unknown; links?: unknown }>,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = req.params.id;
    const body = req.body ?? {};
    if (body.groupID !== undefined && (typeof body.groupID !== "string" || !GROUP_ID.test(body.groupID)))
      return res.status(400).json({ message: "groupID must be 1-64 letters, digits, - or _", fields: ["groupID"] });
    const keepParts = body.partIDs === undefined && body.groupID !== undefined;
    if (!keepParts && (!Array.isArray(body.partIDs) || !body.partIDs.every((p) => typeof p === "string" && p !== "")))
      return res.status(400).json({ message: "partIDs must be a list of part IDs", fields: ["partIDs"] });
    if (!keepParts && ((body.partIDs as string[]).length > MAX_GROUP_PARTS || (body.partIDs as string[]).some((p) => p.length > MAX_PART_ID_LENGTH)))
      return res.status(400).json({ message: `partIDs may list up to ${MAX_GROUP_PARTS} parts, each up to ${MAX_PART_ID_LENGTH} characters`, fields: ["partIDs"] });
    if (body.links !== undefined && typeof body.links !== "string")
      return res.status(400).json({ message: "links must be text", fields: ["links"] });
    if (typeof body.links === "string" && body.links.length > MAX_LINKS_LENGTH)
      return res.status(400).json({ message: `links may be up to ${MAX_LINKS_LENGTH} characters`, fields: ["links"] });
    const partIDs = keepParts ? [] : [...new Set(body.partIDs as string[])];
    const groupID = (body.groupID as string | undefined) ?? randomUUID();
    if (body.groupID === undefined && partIDs.length < 2)
      return res.status(400).json({ message: "A new group needs at least 2 parts", fields: ["partIDs"] });
    const links = body.links as string | undefined;
    const now = new Date();
    const { updatedBy } = updatedByOf(req);

    // $literal: IDs and links are values, never field paths or operators.
    const groups = { $ifNull: ["$cncGroups", []] };
    const others = {
      $map: {
        input: { $filter: { input: groups, cond: { $ne: ["$$this.id", { $literal: groupID }] } } },
        as: "g",
        in: { $mergeObjects: ["$$g", { partIDs: { $setDifference: ["$$g.partIDs", { $literal: partIDs }] } }] },
      },
    };
    const mine = { $arrayElemAt: [{ $filter: { input: groups, cond: { $eq: ["$$this.id", { $literal: groupID }] } } }, 0] };
    const updated = {
      $mergeObjects: [
        { createdAt: now, links: "" },
        { $ifNull: [mine, {}] },
        { id: { $literal: groupID }, updatedAt: now },
        keepParts ? {} : { partIDs: { $literal: partIDs } },
        links !== undefined ? { links: { $literal: links } } : {},
      ],
    };
    // Parts the work order doesn't list yet, with the schema's defaults (the
    // native driver below doesn't apply them). Only the missing ones are added.
    const newParts = new WorkOrder({
      parts: partIDs.map((partID) => ({ partID, createdAt: now, updatedAt: now })),
    }).toObject().parts;
    const addParts = {
      parts: {
        $concatArrays: [
          { $ifNull: ["$parts", []] },
          {
            $filter: {
              input: { $literal: newParts },
              cond: { $not: [{ $in: ["$$this.partID", { $ifNull: ["$parts.partID", []] }] }] },
            },
          },
        ],
      },
    };
    const pipeline = [
      {
        $set: {
          ...(partIDs.length > 0 ? addParts : {}),
          ...(updatedBy ? { updatedBy: { $literal: updatedBy } } : {}),
          updatedAt: now,
          cncGroups: {
            $filter: {
              input: {
                $concatArrays: [
                  others,
                  // Links only: an existing group is updated, a missing one isn't made.
                  keepParts ? { $cond: [{ $eq: [{ $type: mine }, "object"] }, [updated], []] } : partIDs.length >= 2 ? [updated] : [],
                ],
              },
              cond: { $gte: [{ $size: "$$this.partIDs" }, 2] },
            },
          },
        },
      },
    ];

    const beforeGroups = await WorkOrder.findOne({ id }, { cncGroups: 1 }).lean<Record<string, any>>();
    // Native driver: one atomic pipeline update.
    const result = await WorkOrder.collection.findOneAndUpdate({ id }, pipeline, { returnDocument: "after" });
    if (!result) return res.status(404).json({ message: `Work order ${id} not found` });
    const cncGroups = (result as { cncGroups?: { id?: string }[] }).cncGroups ?? [];
    // A links-only change for a group someone removed meanwhile wasn't saved: say so.
    if (keepParts && !cncGroups.some((g) => g.id === groupID))
      return res.status(409).json({ message: "This CNC group was changed or removed by someone else; reload the page" });
    const woName = (result as Record<string, any>).name || id;
    recordAudit(req, res, {
      action: "update", collection: "workOrder", recordId: id, recordName: woName,
      before: { cncGroups: beforeGroups?.cncGroups ?? [] }, after: { cncGroups: (result as Record<string, any>).cncGroups ?? [] },
    });
    recordEvent({
      kind: "workOrder.cncGroup", who: updatedBy, record: { kind: "workOrder", id, name: woName },
      message: `${whoOf(updatedBy)} ${keepParts ? "changed the G-code links of" : partIDs.length >= 2 ? "set" : "dissolved"} a CNC job in work order ${woName}`,
      details: { groupID, ...(keepParts ? {} : { partIDs }), ...(links !== undefined ? { links } : {}) },
    });
    return res.status(200).json({ groupID, cncGroups });
  } catch (err) {
    return next(err);
  }
}
