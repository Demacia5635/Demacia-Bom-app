/**
 * One-off migration (admin): configured sub-assemblies' records saved under
 * the untagged ID.
 *
 * Since extension panel 6.1.8 a sub-assembly's BOM is read in its instance's
 * configuration, and its record ID carries the configuration's tag:
 * <doc>_<w|v|m>_<wvm>_<elem>_<bomID>_c<8 hex> (configTag in
 * extension/panel/bom/models/onshapeKeys.ts; none for no or the default
 * configuration). Records published before are under the untagged ID. The
 * server doesn't store the configuration, so it can't work out the tag: the
 * panel's next Publish BOM saves the tagged record ("twin") and relinks the
 * parent, and this route then merges the old record into its twin.
 *
 * POST /api/admin/boms/merge-config-twins { apply?: true, ids?: string[] }
 * - A dry run unless apply is true: the plan, nothing written.
 * - In boms and parts (a bought kit is also a part record under the same ID),
 *   an old record O (untagged ID) with a twin T (O's ID + "_c" + 8 hex) is:
 *   - merge: exactly one twin, and no BOM lists O (subAssemblies or parts);
 *   - stillLinked: a BOM still lists O (its parent wasn't republished yet, or
 *     uses the default configuration, where O is right). Left alone;
 *   - ambiguous: several twins, so O's data can't be given to one. Left alone;
 *   - conflict: a work order lists both O and T (two lines would become one).
 *     Left alone.
 * - Merging: T's empty fields are filled from O (never overwritten; the image
 *   as a set), work orders linking O link T (bomID, lines, CNC groups;
 *   deleted ones too, so a restore finds them), O is deleted (whole in the
 *   audit log and server log), then O's Drive files no record uses go to
 *   Drive's trash (30 days). Each is re-checked right before its writes.
 * - Running it again changes nothing: a merged O is gone.
 */
import type { NextFunction, Request, Response } from "express";
import Bom from "../../models/Bom";
import Part from "../../models/Part";
import WorkOrder from "../../models/WorkOrder";
import { escapeRegex } from "../../lib/onshapeIds";
import { catalogKeyOf } from "../../lib/catalogNumbers";
import { drive } from "../../services/drive/driveClient";
import { forgetFile } from "../../services/drive/imageCache";
import { recordUsingFile } from "../drive/driveController";
import { driveFilesOf } from "../parts/orphanParts";
import { plainRecord, recordAudit } from "../../services/records/audit";
import { recordEvent, whoOf } from "../../services/records/events";
import { updatedByOf } from "../shared/upsert";
import { workOrderLabel } from "../../lib/workOrderLabel";

type Rec = Record<string, any>;
type Collection = "bom" | "part";

/** An untagged record ID: <doc>_<w|v|m>_<wvm>_<elem>_<bomID>. */
const OLD_ID = /^[0-9a-f]{24}_[wvm]_[0-9a-f]{24}_[0-9a-f]{24}_[A-Za-z0-9]+$/;
/** A tagged one: the untagged ID + "_c" + 8 hex. */
const TAGGED_ID = /^(.+)_c[0-9a-f]{8}$/;
const MAX_IDS = 200;

/** Fields copied to T when it has none. Not vendor / markedStandard / partType (they decide how parents list it: the publish sets them). */
const FILL: Record<Collection, readonly string[]> = {
    bom: ["name", "catalogNumber", "projectCatalogNumber", "description", "engineer", "comments", "onshapeURL"],
    // Not mass / size / STL / Parasolid: they come from Onshape, in T's configuration.
    part: ["name", "catalogNumber", "description", "engineer", "material", "price", "productionType", "comments", "links", "onshapeURL", "wantStl", "wantParasolid"],
};
/** The image: copied as a set, when T has none of it. */
const IMAGE = ["avatarID", "driveFileId", "imageUrl"] as const;

const empty = (value: unknown) => value === undefined || value === null || (typeof value === "string" && value.trim() === "");

/** The fields T gets from O: each empty on T and set on O. */
export function fillsFor(collection: Collection, old: Rec, twin: Rec): Rec {
    const fills: Rec = {};
    for (const field of FILL[collection]) if (empty(twin[field]) && !empty(old[field])) fills[field] = old[field];
    // A part's catalog number only where it gives no catalogKey (a bought kit): a made part's is its identity.
    if (collection === "part" && "catalogNumber" in fills && catalogKeyOf({ ...twin, ...fills })) delete fills.catalogNumber;
    if (IMAGE.every((field) => empty(twin[field]))) for (const field of IMAGE) if (!empty(old[field])) fills[field] = old[field];
    return fills;
}

/** A work order with O's ID replaced by T's: what changes ({} when nothing), or null when it would list both. */
function workOrderRewrite(collection: Collection, order: Rec, oldId: string, newId: string): Rec | null {
    if (collection === "bom") return order.bomID === oldId ? { bomID: newId } : {};
    const lines: Rec[] = order.parts ?? [];
    const groups: Rec[] = order.cncGroups ?? [];
    const set: Rec = {};
    if (lines.some((l) => l.partID === oldId)) {
        if (lines.some((l) => l.partID === newId)) return null;
        set.parts = lines.map((l) => (l.partID === oldId ? { ...l, partID: newId } : l));
    }
    if (groups.some((g) => (g.partIDs ?? []).includes(oldId))) {
        set.cncGroups = groups.map((g) => ({ ...g, partIDs: [...new Set((g.partIDs ?? []).map((id: string) => (id === oldId ? newId : id)))] }));
    }
    return set;
}

export interface MergeItem {
    collection: Collection;
    oldId: string;
    newId: string;
    name?: string;
    catalogNumber?: string;
    fills: Rec;
    workOrders: { id: string; name?: string; deleted: boolean; fields: string[] }[];
    filesToTrash: string[];
}
export interface TwinPlan {
    merge: MergeItem[];
    stillLinked: { collection: Collection; oldId: string; twins: string[]; linkedBy: { id: string; name?: string }[] }[];
    ambiguous: { collection: Collection; oldId: string; twins: string[] }[];
    conflicts: { collection: Collection; oldId: string; newId: string; reason: string }[];
}

/** The plan, from every BOM, part and work order. Pure: reads and writes nothing. `only`: just these old IDs. */
export function planConfigTwins(input: { boms: Rec[]; parts: Rec[]; workOrders: Rec[] }, only?: Set<string>): TwinPlan {
    const plan: TwinPlan = { merge: [], stillLinked: [], ambiguous: [], conflicts: [] };
    const linkers = new Map<string, Rec[]>();
    for (const bom of input.boms) {
        const ids = new Set<string>([...(bom.subAssemblies ?? []).map((s: Rec) => s?.bomID), ...(bom.parts ?? []).map((p: Rec) => p?.partID)]);
        for (const id of ids) if (typeof id === "string") linkers.set(id, [...(linkers.get(id) ?? []), bom]);
    }
    const removed = new Set<Rec>();
    for (const [collection, records] of [["bom", input.boms], ["part", input.parts]] as const) {
        const byId = new Map(records.map((r) => [r.id, r]));
        const twins = new Map<string, string[]>();
        for (const record of records) {
            const base = TAGGED_ID.exec(String(record.id ?? ""))?.[1];
            if (base && OLD_ID.test(base) && byId.has(base) && (!only || only.has(base))) twins.set(base, [...(twins.get(base) ?? []), record.id]);
        }
        for (const [oldId, ids] of [...twins].sort(([a], [b]) => a.localeCompare(b))) {
            ids.sort();
            const linkedBy = linkers.get(oldId) ?? [];
            if (ids.length > 1) {
                plan.ambiguous.push({ collection, oldId, twins: ids });
                continue;
            }
            if (linkedBy.length) {
                plan.stillLinked.push({ collection, oldId, twins: ids, linkedBy: linkedBy.map((b) => ({ id: b.id, name: b.name })) });
                continue;
            }
            const old = byId.get(oldId)!;
            const newId = ids[0];
            const workOrders: MergeItem["workOrders"] = [];
            let conflict = "";
            for (const order of input.workOrders) {
                const set = workOrderRewrite(collection, order, oldId, newId);
                if (set === null) conflict = `work order ${workOrderLabel(order)} lists both`;
                else if (Object.keys(set).length) workOrders.push({ id: order.id, name: order.name, deleted: !!order.deletion, fields: Object.keys(set) });
            }
            if (conflict) {
                plan.conflicts.push({ collection, oldId, newId, reason: conflict });
                continue;
            }
            removed.add(old);
            plan.merge.push({
                collection, oldId, newId, name: old.name, catalogNumber: old.catalogNumber,
                fills: fillsFor(collection, old, byId.get(newId)!), workOrders, filesToTrash: [],
            });
        }
    }
    // O's files that no remaining record (or a fill) uses, each once.
    const inUse = new Set<string>();
    for (const record of [...input.boms, ...input.parts]) if (!removed.has(record)) for (const id of driveFilesOf(record)) inUse.add(id);
    for (const item of plan.merge) for (const id of driveFilesOf(item.fills)) inUse.add(id);
    const all = [...input.boms.map((r) => ["bom", r] as const), ...input.parts.map((r) => ["part", r] as const)];
    for (const item of plan.merge) {
        const old = all.find(([c, r]) => c === item.collection && r.id === item.oldId)![1];
        for (const id of driveFilesOf(old)) if (!inUse.has(id)) {
            item.filesToTrash.push(id);
            inUse.add(id);
        }
    }
    return plan;
}

const modelOf = (collection: Collection): any => (collection === "bom" ? Bom : Part);

/** Why O can't be merged into T now (re-read from the database), or null. */
async function refusal(collection: Collection, oldId: string, newId: string): Promise<string | null> {
    const Model = modelOf(collection);
    if (!(await Model.findOne({ id: oldId }, { id: 1 }).lean())) return "not found (already merged?)";
    const twins = await Model.find({ id: new RegExp(`^${escapeRegex(oldId)}_c[0-9a-f]{8}$`) }, { id: 1 }).lean();
    if (twins.length !== 1 || twins[0].id !== newId) return `its twins changed (now: ${twins.map((t: Rec) => t.id).join(", ") || "none"})`;
    const parent = await Bom.findOne({ $or: [{ "subAssemblies.bomID": oldId }, { "parts.partID": oldId }] }, { id: 1, name: 1 }).lean<Rec>();
    if (parent) return `is listed by assembly ${parent.name || parent.id} (${parent.id})`;
    return null;
}

/**
 * POST /api/admin/boms/merge-config-twins { apply?: true, ids?: string[] }:
 * 200 { dryRun, merge, stillLinked, ambiguous, conflicts } and, when applied,
 * { merged, refused } (a partial success is still 200).
 */
export async function mergeConfigTwins(req: Request, res: Response, next: NextFunction) {
    try {
        const { apply, ids } = req.body ?? {};
        if (apply !== undefined && typeof apply !== "boolean") return res.status(400).json({ message: "apply must be true or false", fields: ["apply"] });
        if (ids !== undefined && !(Array.isArray(ids) && ids.length > 0 && ids.length <= MAX_IDS && ids.every((id) => typeof id === "string" && id !== "" && id.length <= 300)))
            return res.status(400).json({ message: `ids must be a list of 1-${MAX_IDS} record IDs`, fields: ["ids"] });
        const [boms, parts, workOrders] = await Promise.all([
            Bom.find({}).lean<Rec[]>(), Part.find({}).lean<Rec[]>(), WorkOrder.find({}).lean<Rec[]>(),
        ]);
        const plan = planConfigTwins({ boms, parts, workOrders }, ids ? new Set(ids) : undefined);
        if (apply !== true) return res.status(200).json({ dryRun: true, ...plan });

        const who = updatedByOf(req).updatedBy ?? "";
        const logTag = `[merge config twins ${res.locals.requestId}]`;
        const merged: Rec[] = [];
        const refused: { collection: Collection; oldId: string; reason: string }[] = [];
        for (const item of plan.merge) {
            const { collection, oldId, newId } = item;
            const Model = modelOf(collection);
            const reason = await refusal(collection, oldId, newId);
            const orders = reason ? [] : await WorkOrder.find({ $or: [{ bomID: oldId }, { "parts.partID": oldId }, { "cncGroups.partIDs": oldId }] }).lean<Rec[]>();
            const sets = orders.map((order) => ({ order, set: workOrderRewrite(collection, order, oldId, newId) }));
            const both = sets.find((s) => s.set === null);
            if (reason || both) {
                refused.push({ collection, oldId, reason: reason ?? `work order ${workOrderLabel(both!.order)} lists both` });
                continue;
            }
            // Fresh records: the fills as they are now.
            const old: Rec | null = await Model.findOne({ id: oldId }).lean();
            const twin: Rec | null = await Model.findOne({ id: newId }).lean();
            if (!old || !twin) {
                refused.push({ collection, oldId, reason: "not found (changed meanwhile)" });
                continue;
            }
            const fills = fillsFor(collection, old, twin);
            if (Object.keys(fills).length) {
                await Model.updateOne({ id: newId }, { $set: fills });
                recordAudit(req, res, { action: "update", collection, recordId: newId, recordName: twin.name, before: plainRecord(twin), after: { ...plainRecord(twin), ...fills } });
            }
            const rewritten: string[] = [];
            for (const { order, set } of sets) {
                if (!set || !Object.keys(set).length) continue;
                await WorkOrder.updateOne({ id: order.id }, { $set: set });
                recordAudit(req, res, { action: "update", collection: "workOrder", recordId: order.id, recordName: workOrderLabel(order), changes: [{ field: Object.keys(set).join(", "), before: oldId, after: newId }] });
                rewritten.push(order.id);
            }
            const deleted: Rec | null = await Model.findOneAndDelete({ id: oldId }).lean();
            if (deleted) recordAudit(req, res, { action: "merge", collection, recordId: oldId, recordName: deleted.name, before: plainRecord(deleted), after: { mergedInto: newId } });
            const filesTrashed: string[] = [];
            for (const fileId of deleted ? driveFilesOf(deleted) : []) {
                try {
                    if (await recordUsingFile(fileId)) continue; // T (a fill) or another record uses it
                    if (await drive.isInTeamFolders(fileId)) {
                        await drive.deleteFile(fileId); // to Drive's trash
                        forgetFile(fileId);
                        filesTrashed.push(fileId);
                    }
                } catch (err: any) {
                    console.error(`${logTag} couldn't trash Drive file ${fileId} of ${collection} ${oldId}:`, err?.message ?? err);
                }
            }
            const { _id, __v, ...record } = deleted ?? {};
            console.log(`${logTag} by ${who || "unknown"}: ${collection} ${oldId} -> ${newId}; filled [${Object.keys(fills).join(", ")}]; work orders [${rewritten.join(", ")}]; files to Drive's trash [${filesTrashed.join(", ")}]; record: ${JSON.stringify(record)}`);
            recordEvent({
                kind: "boms.mergeConfigTwin", who, record: { kind: collection, id: newId, name: twin.name || old.name },
                message: `${whoOf(who)} merged the old ${collection === "bom" ? "assembly" : "part"} record of ${old.name || oldId} into its configuration's record`,
                details: { from: oldId, to: newId, filled: Object.keys(fills), workOrders: rewritten, filesTrashed },
            });
            merged.push({ collection, oldId, newId, filled: Object.keys(fills), workOrders: rewritten, filesTrashed });
        }
        return res.status(200).json({ dryRun: false, ...plan, merged, refused });
    } catch (err) {
        return next(err);
    }
}
