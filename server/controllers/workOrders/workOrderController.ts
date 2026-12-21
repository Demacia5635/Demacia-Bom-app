import { randomUUID } from "crypto";
import { workOrderLabel } from "../../lib/workOrderLabel";
import { NextFunction, Request, Response } from "express";
import WorkOrder, { LIVE_ORDERS } from "../../models/WorkOrder";
import Part from "../../models/Part";
import { cleanUpdateBody, updatedByOf, upsertByID } from "../shared/upsert";
import { makeListAll } from "../shared/listAll";
import { hiddenOrderReply } from "./workOrderDeletes";
import { recordEvent, whoOf } from "../../services/records/events";
import { bomLineIDs, creationSnapshot } from "./workOrderSummary";
import { diffRecords, plainRecord, recordAudit } from "../../services/records/audit";
import { BOUGHT_STATUSES, MADE_STATUSES, MANUFACTURING_METHODS, PRIORITIES } from "../../../shared/util/workOrders/workOrderOptions";
import { cncMergeCheck } from "../../../shared/util/workOrders/cncRules";
import { imageFieldError } from "../../lib/imageFields";
import { SerialsNotReady, withNewSerial } from "../../services/records/workOrderSerials";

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
export const getAllWorkOrders = makeListAll(WorkOrder, { createdAt: 1, id: 1 }, ["name", "description", "workOrderOwner", "id"], ["bomID"], LIVE_ORDERS);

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

/** A serial number as written in an address: 1-9 digits, nothing else. */
const SERIAL = /^\d{1,9}$/;

/** GET /serial/:serial: the work order with this serial number (#50), or 404. Same access as GET /id/:id. */
export async function getWorkOrderBySerial(
  req: Request<{ serial: string }>,
  res: Response,
  next: NextFunction,
) {
  try {
    const serial = req.params.serial;
    if (!SERIAL.test(serial)) return res.status(400).json({ code: "BAD_SERIAL", message: "A serial number is 1-9 digits", fields: ["serial"] });
    const workOrder = await WorkOrder.findOne({ serialNumber: Number(serial) });
    if (!workOrder) return res.status(404).json({ message: `Work order ${serial} not found` });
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

/** Most unknown line IDs a LINES_NOT_IN_BOM reply lists (the message names 5). */
const MAX_LISTED_UNKNOWN = 50;

/** Caps on the work order's own text fields (security review L15); the website's form has none. */
const WORK_ORDER_TEXT_CAPS: Record<string, number> = {
  name: 200,
  workOrderOwner: 200,
  bomID: 200,
  avatarID: 200,
  description: 4000,
  comments: 4000,
};

/** A field too long: its message, plus a code and the limit the clients can show in their own words. */
const tooLong = (field: string, max: number) => ({ message: `${field} may be up to ${max} characters`, field, code: "TEXT_TOO_LONG" as const, max });

/** A check's code (and limit) for the 400 reply, when it has one. */
const codeOf = (problem: { code?: string; max?: number }) => ({
  ...(problem.code ? { code: problem.code } : {}),
  ...(problem.max !== undefined ? { max: problem.max } : {}),
});

/** Why the work order's own fields can't be saved, or null. */
function workOrderFieldError(fields: Record<string, unknown>): { message: string; field: string; code?: string; max?: number } | null {
  for (const [field, cap] of Object.entries(WORK_ORDER_TEXT_CAPS)) {
    const value = fields[field];
    if (value === undefined || value === null) continue;
    if (typeof value !== "string") return { message: `${field} must be text`, field };
    if (value.length > cap) return tooLong(field, cap);
  }
  return null;
}

/**
 * A new work order's lines, checked (security review L15): each is an object
 * with a partID (up to 200 characters) that its BOM has (the website sends
 * exactly its BOM's lines, workOrderLines), and its fields pass the per-part
 * route's checks (partChangeError). Two of the website's create values are
 * taken as they are: statusCode 0 (shown as "In Planning") and a method not
 * on the list, which is dropped (the line gets the default) rather than
 * refusing the whole work order.
 */
async function newOrderLines(parts: unknown, bomID: unknown): Promise<{ entries: Record<string, unknown>[] } | { error: string; code?: string; max?: number; partIDs?: string[] }> {
  if (!Array.isArray(parts)) return { error: "parts must be a list of lines" };
  if (parts.length === 0) return { entries: [] };
  if (typeof bomID !== "string" || bomID === "") return { error: "A work order with parts needs its bomID" };
  const entries: Record<string, unknown>[] = [];
  for (const part of parts) {
    if (!part || typeof part !== "object" || Array.isArray(part)) return { error: "Each line must be an object with a partID" };
    const line = { ...(part as Record<string, unknown>) };
    const partID = line.partID;
    if (typeof partID !== "string" || partID === "" || partID.length > MAX_PART_ID_LENGTH)
      return { error: `Each line needs a partID of 1-${MAX_PART_ID_LENGTH} characters` };
    if (Object.hasOwn(line, "manufacturingMethod") && !(typeof line.manufacturingMethod === "string" && (line.manufacturingMethod === "" || PART_FIELD_CHOICES.manufacturingMethod.has(line.manufacturingMethod))))
      delete line.manufacturingMethod;
    // Only partID and the editable fields are kept (N4): the dates, updatedBy
    // and the creation snapshot are the server's, set by the caller.
    const kept: Record<string, unknown> = { partID };
    for (const field of EDITABLE_PART_FIELDS) if (Object.hasOwn(line, field)) kept[field] = line[field];
    const { statusCode, ...rest } = kept;
    const invalid = partChangeError(statusCode === 0 ? rest : kept, undefined);
    if (invalid) return { error: `Line ${partID}: ${invalid.message}`, ...codeOf(invalid) };
    entries.push(kept);
  }
  const inBom = await bomLineIDs(bomID);
  const unknown = entries.map((p) => p.partID as string).filter((p) => !inBom.has(p));
  if (unknown.length > 0)
    return {
      error: `Not in the work order's BOM: ${unknown.slice(0, 5).join(", ")}${unknown.length > 5 ? ` and ${unknown.length - 5} more` : ""}. Reload the assembly and try again.`,
      code: "LINES_NOT_IN_BOM",
      partIDs: unknown.slice(0, MAX_LISTED_UNKNOWN),
    };
  return { entries };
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
    const fieldError = workOrderFieldError(fields);
    if (fieldError) return res.status(400).json({ message: fieldError.message, fields: [fieldError.field], ...codeOf(fieldError) });
    const update: Record<string, unknown> = { $set: { ...fields, ...updatedByOf(req), id: id } };
    const isNew = !(await WorkOrder.exists({ id }));
    // Lines are written only on create, so they're checked (and used) only then.
    if (parts !== undefined && isNew) {
      const lines = await newOrderLines(uniqueParts(parts), fields.bomID);
      if ("error" in lines) {
        const { error, partIDs, ...codes } = lines;
        return res.status(400).json({ message: error, fields: ["parts"], ...codeOf(codes), ...(partIDs ? { partIDs } : {}) });
      }
      // A new work order also records each part's revision and quantity now (#/stale).
      const snapshot = await creationSnapshot(fields.bomID as string, lines.entries.map((p) => p.partID as string));
      const now = new Date();
      const by = updatedByOf(req);
      update.$setOnInsert = {
        parts: lines.entries.map((p) => ({ ...p, ...by, createdAt: now, updatedAt: now, ...(snapshot.get(p.partID as string) ?? {}) })),
      };
    }

    const before = await WorkOrder.findOne({ id }).lean<Record<string, any>>();
    // A deleted (or waiting) work order isn't saved, e.g. from a tab left open (M4).
    if (before?.deletion) return hiddenOrderReply(res, before);
    // Image fields: a Drive file ID, a data: image or empty (security review L9).
    const imageProblem = imageFieldError(fields, before);
    if (imageProblem) return res.status(400).json({ message: imageProblem.message, fields: [imageProblem.field] });
    // A new work order gets the next serial number (workOrderSerials.ts), in the same atomic write.
    let saved: { doc: unknown; created: boolean };
    try {
      saved = isNew
        ? await withNewSerial((serialNumber) => upsertByID(WorkOrder, id, { ...update, $setOnInsert: { ...((update.$setOnInsert as object) ?? {}), serialNumber } }))
        : await upsertByID(WorkOrder, id, update);
    } catch (err) {
      if (err instanceof SerialsNotReady) return res.status(503).json({ code: err.code, message: err.message });
      throw err;
    }
    const { doc: workOrder, created } = saved;
    recordAudit(req, res, {
      action: created ? "create" : "update", collection: "workOrder", recordId: id,
      recordName: workOrderLabel(workOrder as Record<string, any> | null, id), before, after: plainRecord(workOrder),
    });

    const who = updatedByOf(req).updatedBy;
    const name = workOrderLabel(workOrder as Record<string, any> | null, id);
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

/** The choices the website offers (shared/util/workOrders/workOrderOptions.ts); "" = cleared. */
const PART_FIELD_CHOICES: Record<string, Set<string>> = {
  statusCode: new Set([...MADE_STATUSES, ...BOUGHT_STATUSES]),
  Priority: new Set(PRIORITIES),
  manufacturingMethod: new Set(MANUFACTURING_METHODS),
};
const PART_TEXT_FIELDS = ["productionGCOwner", "productionMakingOwner", "comments", "links", "approxArrivalDate"];
const MAX_PART_TEXT_LENGTH = 4000;

/**
 * Why these per-part changes can't be saved (a message and its field), or
 * null. A value equal to the one stored is always accepted, so an old work
 * order's status from before the current lists still saves when the website
 * sends it back unchanged with another edit.
 */
function partChangeError(changes: Record<string, unknown>, stored: Record<string, unknown> | undefined): { message: string; field: string; code?: string; max?: number } | null {
  for (const [field, value] of Object.entries(changes)) {
    if (stored && Object.hasOwn(stored, field) && stored[field] === value) continue;
    const choices = PART_FIELD_CHOICES[field];
    if (choices) {
      if (typeof value !== "string") return { message: `${field} must be text`, field };
      if (value !== "" && !choices.has(value)) return { message: `${field} must be one of: ${[...choices].join(", ")}`, field };
    } else if (PART_TEXT_FIELDS.includes(field)) {
      if (value !== null && typeof value !== "string") return { message: `${field} must be text`, field };
      if (typeof value === "string" && value.length > MAX_PART_TEXT_LENGTH) return tooLong(field, MAX_PART_TEXT_LENGTH);
    }
  }
  return null;
}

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
    const invalid = partChangeError(changes, beforeOrder?.parts?.[0]);
    if (invalid) return res.status(400).json({ message: invalid.message, fields: [invalid.field], ...codeOf(invalid) });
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
    const woName = workOrderLabel(result as Record<string, any>, id);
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
      return res.status(400).json({ message: `links may be up to ${MAX_LINKS_LENGTH} characters`, fields: ["links"], code: "TEXT_TOO_LONG", max: MAX_LINKS_LENGTH });
    const partIDs = keepParts ? [] : [...new Set(body.partIDs as string[])];
    const groupID = (body.groupID as string | undefined) ?? randomUUID();
    if (body.groupID === undefined && partIDs.length < 2)
      return res.status(400).json({ message: "A new group needs at least 2 parts", fields: ["partIDs"] });
    if (partIDs.length > 0) {
      const order = await WorkOrder.findOne({ id }, { bomID: 1, "parts.partID": 1, cncGroups: 1 }).lean<Record<string, any>>();
      if (!order) return res.status(404).json({ message: `Work order ${id} not found` });
      // Only parts the work order lists, or lines of its live BOM (added since it was made).
      const known = new Set<string>((order.parts ?? []).map((p: { partID?: string }) => p.partID));
      const unknown = partIDs.filter((p) => !known.has(p));
      if (unknown.length > 0 && typeof order.bomID === "string" && order.bomID) {
        const lines = await bomLineIDs(order.bomID);
        unknown.splice(0, unknown.length, ...unknown.filter((p) => !lines.has(p)));
      }
      if (unknown.length > 0)
        return res.status(400).json({
          message: `Not in this work order or its BOM: ${unknown.slice(0, 5).join(", ")}${unknown.length > 5 ? ` and ${unknown.length - 5} more` : ""}`,
          fields: ["partIDs"],
          code: "LINES_NOT_IN_BOM",
          partIDs: unknown.slice(0, MAX_LISTED_UNKNOWN),
        });
      // The CNC rule (cncMergeCheck, as the website checks before merging) when
      // parts join a group. Taking parts out isn't checked, so a group made
      // before a part's size or material changed can still be shrunk.
      const current: string[] = (order.cncGroups ?? []).find((g: { id?: string }) => g.id === groupID)?.partIDs ?? [];
      if (partIDs.length >= 2 && partIDs.some((p) => !current.includes(p))) {
        const records = await Part.find({ id: { $in: partIDs } }, { id: 1, size: 1, material: 1 }).lean<Record<string, any>[]>();
        const byID = new Map(records.map((p) => [p.id, p]));
        const check = cncMergeCheck(partIDs.map((p) => ({ size: byID.get(p)?.size, material: byID.get(p)?.material })));
        if (!check.ok) return res.status(400).json({ message: check.reason, fields: ["partIDs"] });
      }
    }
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
    const woName = workOrderLabel(result as Record<string, any>, id);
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
