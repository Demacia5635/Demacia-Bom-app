import { NextFunction, Request, Response } from "express";
import Part from "../../models/Part";
import { cleanUpdateBody, isDuplicateKeyError, updatedByOf, upsertByID } from "../shared/upsert";
import { partInUse } from "./orphanParts";
import { FIELD_LABELS, changedFields, isStandardPart, revisionUpdate } from "./partRevision";
import { recordEvent, whoOf } from "../../services/records/events";
import { plainRecord, recordAudit } from "../../services/records/audit";
import { RECORD_ID, validBodyOnshapeID } from "../../lib/onshapeIds";
import { rememberMovedOff, unsignedFileChangeProblem } from "../../services/auth/recentUploads";
import { makeGetByIds } from "../shared/getByIds";
import { makeListAll } from "../shared/listAll";
import { catalogKeyOf, catalogKeyQuery, preferredOf } from "../../lib/catalogNumbers";
import { isWebsiteSave, websitePartProblem } from "./websitePartFields";
import { recordTypeChange, resolvePartType } from "./partTypeSave";
import { refreshPendingLater } from "../../services/productionFiles/productionFiles";
import { imageFieldError } from "../../lib/imageFields";
import { measureChangeError } from "../../lib/onshapeMeasures";
import { STL_UNITS_MM, stlUnitsChange } from "./stlUnitsSave";

interface OnshapeID {
  documentID: string;
  wvmType: "w" | "v" | "m";
  wvmID: string;
  elementID: string;
  partID: string;
}

function formID(OnshapeID: OnshapeID): string {
  return `${OnshapeID.documentID}_${OnshapeID.wvmType}_${OnshapeID.wvmID}_${OnshapeID.elementID}_${OnshapeID.partID}`;
}

function parseOnshapeIDFromCompoundKey(id: string): OnshapeID | null {
  if (!id || !id.includes("_")) return null;
  const parts = id.split("_");
  if (parts.length < 5) return null;

  return {
    documentID: parts[0],
    wvmType: (parts[1] as "w" | "v" | "m") || "w",
    wvmID: parts[2],
    elementID: parts[3],
    partID: parts[4],
  };
}

/** The record id form of an Onshape key, or "" when it isn't one. */
function keyOf(onshapeID: Partial<OnshapeID> | null | undefined): string {
  const { documentID, wvmType, wvmID, elementID, partID } = onshapeID ?? {};
  return documentID && wvmType && wvmID && elementID && partID ? formID({ documentID, wvmType, wvmID, elementID, partID } as OnshapeID) : "";
}

/** The other made part that holds this catalogKey, if any (several only before the merge). */
async function catalogHolder(catalogKey: string, exceptId: string): Promise<Record<string, any> | null> {
  const found = await Part.find(catalogKeyQuery([catalogKey]), {
    id: 1, name: 1, catalogNumber: 1, isStandardContent: 1, markedStandard: 1, partType: 1, vendor: 1, updatedAt: 1,
  }).lean<Record<string, any>[]>();
  return preferredOf(found.filter((part) => part.id !== exceptId && catalogKeyOf(part) === catalogKey));
}

/** The 409 reply when a catalog number belongs to another part. Nothing is saved. */
function catalogTaken(res: Response, holder: Record<string, any>, catalogNumber: unknown) {
  const label = `${holder.name || holder.id} (${holder.id})`;
  return res.status(409).json({
    code: "CATALOG_NUMBER_TAKEN",
    message: `Catalog number ${String(catalogNumber ?? "").trim()} already belongs to part ${label}: a catalog number is one part. `
      + "Save that part instead (its record follows the part to its new Onshape ID). Nothing was saved.",
    fields: ["catalogNumber"],
    conflictsWith: { id: holder.id, name: holder.name, catalogNumber: holder.catalogNumber },
  });
}

/** GET /all: every part, or one page of them (see makeListAll). */
export const getAllParts = makeListAll(Part, { id: 1 }, ["name", "catalogNumber", "description", "vendor", "id"]);

/**
 * Read-only lookup of a saved part. 404 when there is no such part: a GET
 * never creates records (saving goes through POST /id/:id). The Onshape link
 * and identity are filled in on the response when the record lacks them.
 */
export async function getPartByID(req: Request<{ id: string }>, res: Response, next: NextFunction) {
  try {
    const id = req.params.id;
    const part = await Part.findOne({ id }).lean<Record<string, any>>();
    if (!part) return res.status(404).json({ message: `Part ${id} not found` });

    const onshapeID = part.onshapeID?.documentID ? part.onshapeID : parseOnshapeIDFromCompoundKey(id);
    if (onshapeID?.documentID) {
      const { documentID, wvmType = "w", wvmID, elementID, partID } = onshapeID;
      part.onshapeID = onshapeID;
      part.onshapeURL ||= `https://cad.onshape.com/documents/${documentID}/${wvmType}/${wvmID}/e/${elementID}?partId=${partID}`;
    }

    return res.status(200).json(part);
  } catch (err) {
    return next(err);
  }
}

// Inside partController.ts (or wherever parts are upserted/fetched)
export async function upsertPartByID(
  req: Request<{ id: string }, unknown, any>,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = req.params.id;
    // Well-formed Onshape IDs only, checked before any query (security review H1).
    if (!validBodyOnshapeID(req.body?.onshapeID, "partID")) {
      return res.status(400).json({ message: "onshapeID must hold Onshape IDs (24-character hex, wvmType w, v or m)", fields: ["onshapeID"] });
    }
    // The stored part: for the name below and the revision (200 vs 201 comes
    // from the write itself).
    const existing = await Part.findOne({ id: id }).lean<Record<string, any>>();
    // A new part's ID must look like Onshape's (security review H2); existing
    // records with other IDs can still be edited.
    if (!existing && !RECORD_ID.test(id)) {
      return res.status(400).json({ message: "A new part's ID must be documentID_wvmType_wvmID_elementID_partID (Onshape IDs)", fields: ["id"] });
    }

    // geometryHash: a string up to 200 characters. A blank one is left out, so
    // the stored hash stays and the next real one is compared with it.
    const geometryHash = req.body?.geometryHash;
    if (geometryHash !== undefined && geometryHash !== null && (typeof geometryHash !== "string" || geometryHash.length > 200)) {
      return res.status(400).json({ message: "geometryHash must be text of at most 200 characters", fields: ["geometryHash"] });
    }

    const body = cleanUpdateBody(req.body);
    // Mass and size first: a website save changing them keeps its own code (MEASURED_IN_ONSHAPE).
    const measureProblem = measureChangeError(body, existing, res.locals.user);
    if (measureProblem) return res.status(400).json({ code: "MEASURED_IN_ONSHAPE", message: measureProblem.message, fields: [measureProblem.field] });
    // The website changes comments and price only (websitePartFields.ts).
    if (isWebsiteSave(res.locals.user)) {
      const problem = websitePartProblem(body, existing);
      if (problem) {
        const { status, ...reply } = problem;
        return res.status(status).json(reply);
      }
    }
    // The part type: checked, and always stored (partTypeSave.ts).
    const type = resolvePartType(body, existing, !!res.locals.user);
    if ("problem" in type) {
      const { status, ...reply } = type.problem;
      return res.status(status).json(reply);
    }
    // The STL units marker is the server's to set (stlUnitsSave.ts).
    const stlUnits = stlUnitsChange(body, existing);
    if ("problem" in stlUnits) {
      const { status, ...reply } = stlUnits.problem;
      return res.status(status).json(reply);
    }
    const fields = { ...body };
    delete fields.stlUnits;
    const updateData: any = { ...fields, partType: type.partType, id: id, ...("set" in stlUnits ? { stlUnits: STL_UNITS_MM } : {}) };
    // Image fields: a Drive file ID, a data: image or empty (security review L9).
    const imageProblem = imageFieldError(updateData, existing);
    if (imageProblem) return res.status(400).json({ message: imageProblem.message, fields: [imageProblem.field] });
    if (typeof updateData.geometryHash === "string" && updateData.geometryHash.trim() !== "") updateData.geometryHash = updateData.geometryHash.trim();
    else delete updateData.geometryHash;

    // Fill in a name only when creating a part without a usable one. A partial
    // update (e.g. just file links) leaves the saved name alone.
    if (!existing && (!updateData.name || updateData.name === id)) {
      updateData.name = updateData.title || updateData.catalogNumber || (updateData.onshapeID?.partID ? `Part ${updateData.onshapeID.partID}` : "Unnamed Part");
    } else if ("name" in updateData && (!updateData.name || updateData.name === id)) {
      // Never overwrite a saved name with an empty one or the raw ID.
      delete updateData.name;
    }

    // One part per catalog number (catalogNumbers.ts). Refused (409): a new
    // record, or a renumbered one, taking a number another part holds. Saving
    // a record that already has its number never is, from any Onshape key
    // (the panel's "combine" saves two Onshape parts as one record).
    const merged = { ...(existing ?? {}), ...updateData };
    const catalogKey = catalogKeyOf(merged);
    if (catalogKey && (!existing || catalogKeyOf(existing) !== catalogKey)) {
      const holder = await catalogHolder(catalogKey, id);
      if (holder) return catalogTaken(res, holder, merged.catalogNumber);
    }

    // Without a session, file fields may only point at fresh uploads (security review H4).
    if (!res.locals.user) {
      const fileProblem = await unsignedFileChangeProblem(existing, updateData);
      if (fileProblem) return res.status(403).json({ code: "FILE_CHANGE_NEEDS_SIGN_IN", message: fileProblem.message, fields: [fileProblem.field] });
    }

    // The revision is the server's: bumped only when the geometry changes (partRevision.ts).
    const revision = revisionUpdate(existing, updateData);
    const unset = { ...(revision.$unset ?? {}), ...(catalogKey ? {} : { catalogKey: "" }), ...("unset" in stlUnits ? { stlUnits: "" } : {}) };
    let result;
    try {
      result = await upsertByID(Part, id, {
        ...revision,
        $set: { ...updateData, ...updatedByOf(req), ...(revision.$set ?? {}), ...(catalogKey ? { catalogKey } : {}) },
        ...(Object.keys(unset).length ? { $unset: unset } : {}),
      });
    } catch (err) {
      // The unique catalogKey index: another part took the number at the same moment.
      if (isDuplicateKeyError(err) && (err as { keyPattern?: Record<string, unknown> }).keyPattern?.catalogKey) {
        const holder = await catalogHolder(catalogKey, id);
        if (holder) return catalogTaken(res, holder, merged.catalogNumber);
      }
      throw err;
    }
    const { doc: part, created } = result;
    // The files this save moved the part off may now be deleted without a session.
    rememberMovedOff(existing, updateData);

    recordAudit(req, res, {
      action: created ? "create" : "update", collection: "part", recordId: id,
      recordName: (part as Record<string, any> | null)?.name, before: existing, after: plainRecord(part),
    });
    // #/activity and #/revisions: a new part, or a revision bump (from -> to and what changed).
    const saved = part as Record<string, any> | null;
    const who = updatedByOf(req).updatedBy;
    const name = saved?.name || id;
    // Onshape gave the part a new ID: the record (its id, links, files) followed it.
    const fromKey = existing ? keyOf(existing.onshapeID) || (RECORD_ID.test(id) ? id : "") : "";
    const toKey = keyOf(updateData.onshapeID);
    if (existing && fromKey && toKey && fromKey !== toKey) {
      recordEvent({
        kind: "part.relink", who, record: { kind: "part", id, name },
        message: `${whoOf(who)} re-linked ${name} to its new Onshape part ID`,
        details: { from: fromKey, to: toKey },
      });
    }
    if (type.from) recordTypeChange("part", id, name, who, type.from, type.partType);
    // Its work-order files and drawings: "pending" when the part changed since they were made (#40).
    refreshPendingLater([id]);
    if (created) {
      recordEvent({ kind: "part.create", who, record: { kind: "part", id, name }, message: `${whoOf(who)} added part ${name}` });
    } else if (existing && !isStandardPart(existing) && Number.isInteger(saved?.revision)) {
      const from = Number.isInteger(existing.revision) ? existing.revision : 1;
      if (saved!.revision > from) {
        const fields = changedFields(existing, updateData);
        recordEvent({
          kind: "part.revision", who, record: { kind: "part", id, name },
          message: `${whoOf(who)} changed ${name}: rev ${from} \u2192 ${saved!.revision} (${fields.map((f) => FIELD_LABELS[f]).join(", ")} changed)`,
          details: { from, to: saved!.revision, fields },
        });
      }
    }
    return res.status(created ? 201 : 200).json(part);
  } catch (err) {
    return next(err);
  }
}
/**
 * DELETE /id/:id: deletes a part record, but never one a BOM uses (409
 * PART_IN_USE). The one exception: the leftover part record of an assembly
 * whose standard mark was removed, which the extension deletes right after
 * saving that assembly, while its parent may still list it until it's saved.
 * Drive files are left alone. One log line per delete.
 */
export async function deletePartByID(req: Request<{ id: string }>, res: Response, next: NextFunction) {
  try {
    const id = req.params.id;
    const reason = await partInUse(id, true);
    if (reason) return res.status(409).json({ code: "PART_IN_USE", message: `This part can't be deleted: it ${reason}.` });
    const deleted = await Part.findOneAndDelete({ id: id }).lean<Record<string, any>>();
    if (!deleted) return res.status(404).json({ message: `Part ${id} not found` });
    const { _id, __v, ...record } = deleted;
    recordAudit(req, res, { action: "delete", collection: "part", recordId: id, recordName: deleted.name, before: plainRecord(deleted), after: null });
    const who = updatedByOf(req).updatedBy;
    console.log(`[part delete ${res.locals.requestId}] by ${who || "unknown"}: deleted part ${id} "${deleted.name ?? ""}"; record: ${JSON.stringify(record)}`);
    recordEvent({ kind: "part.delete", who, record: { kind: "part", id, name: deleted.name }, message: `${whoOf(who)} deleted part ${deleted.name || id}` });
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
}

/**
 * Read-only MongoDB lookup of a part by its Onshape identity. 404 when the part
 * isn't saved. It never creates a record or triggers Drive uploads, and it never calls the Onshape API (which counts against the yearly
 * API limit). Used by the Chrome extension to tell saved parts from unsaved ones.
 */
export async function findPartByOnshapeKey(req: Request<OnshapeID>, res: Response, next: NextFunction) {
  try {
    const id = formID(req.params);
    const part = await Part.findOne({ id });
    if (!part) return res.status(404).json({ message: `Part ${id} not found` });
    return res.status(200).json(part);
  } catch (err) {
    return next(err);
  }
}

/**
 * DELETE by Onshape key: turned off (nothing calls it; deleting goes through
 * DELETE /id/:id or the /orphans page, which check that a part isn't used).
 */
export function deletePartByOnshapeKey(req: Request<OnshapeID>, res: Response) {
  res.setHeader("Allow", "GET");
  return res.status(405).json({ message: "Deleting parts by Onshape key is turned off" });
}
/** POST /ids: the Part records with these ids. */
export const getPartsByIds = makeGetByIds(Part);
