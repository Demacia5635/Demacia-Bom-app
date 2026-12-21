/**
 * One-time: merges made parts saved twice with the same catalog number (a
 * part is its catalog number, catalogNumbers.ts), then sets every part's
 * catalogKey and builds the unique catalogKey index. Before this rule, when
 * Onshape gave a Part Studio's parts new IDs, a publish saved each again as a
 * new record (2710-3000, 2026-12-03).
 *
 * For each number on more than one made part:
 * - KEEP the record that BOMs or live work orders use (if several are used:
 *   the newest, and the group needs the user's decision); none used: the
 *   newest. Deleted work orders (M4, kept 30 days for a restore) don't count,
 *   but their links are rewritten too, so a restore finds the parts.
 * - Empty fields of the kept record are filled from the others (newest
 *   first), files included (the file then moves, it isn't trashed).
 * - Links to the others are rewritten to the kept id: BOM parts[] (the
 *   quantities of an item listed twice are added up), work-order lines and
 *   CNC groups (a work order listing both needs the user's decision).
 * - The others are deleted, each kept whole in the audit log (action "merge").
 * - Their Drive files that nothing else uses are listed; trashed only with
 *   --apply-files (Drive's trash keeps them 30 days).
 *
 * Usage (from server/, with the database's .env):
 *   npx tsx scripts/mergeCatalogDuplicates.ts            dry run: prints the plan, writes nothing
 *   npx tsx scripts/mergeCatalogDuplicates.ts --json     the same, as JSON
 *   npx tsx scripts/mergeCatalogDuplicates.ts --apply [--accept-decisions] [--apply-files]
 * The dry run connects with autoIndex and autoCreate off and only reads.
 */
import { catalogKeyOf } from "../lib/catalogNumbers";
import { workOrderLabel } from "../lib/workOrderLabel";

type Rec = Record<string, any>;

/** Fields copied to the kept record when it has none. */
const FILLABLE = [
    "name", "description", "engineer", "material", "mass", "size", "price", "productionType", "comments", "links",
    "onshapeURL", "avatarID", "stlLink", "parasolidLink", "driveFileId", "imageUrl", "wantStl", "wantParasolid",
    "geometryHash", "filesModelVersion",
] as const;
const FILE_FIELDS = ["avatarID", "stlLink", "parasolidLink", "driveFileId"] as const;

const empty = (value: unknown) => value === undefined || value === null || value === "";
const time = (record: Rec) => new Date(record.updatedAt ?? 0).getTime() || 0;
const newestFirst = (a: Rec, b: Rec) => time(b) - time(a) || String(a.id).localeCompare(String(b.id));
const keyOf = (o: Rec | undefined) => (o?.documentID ? `${o.documentID}_${o.wvmType}_${o.wvmID}_${o.elementID}_${o.partID}` : "");

interface RecordSummary {
    id: string;
    name?: string;
    updatedAt?: string;
    onshapeKey: string;
    /** Work orders: their names, "(deleted)" after deleted ones. */
    usedBy: { boms: string[]; workOrders: string[] };
}
interface MergeGroup {
    catalogKey: string;
    keep: RecordSummary;
    remove: RecordSummary[];
    /** Fields set on the kept record (it had none), and which record each comes from. */
    fill: { field: string; value: unknown; from: string }[];
    /** The BOMs and work orders linking to this group's removed records (what the plan's rewrites change for it). */
    bomRewrites: { id: string; name?: string; from: string[] }[];
    workOrderRewrites: { id: string; name?: string; deleted: boolean; from: string[] }[];
    /** Files of the removed records nothing else uses. */
    filesToTrash: { fileId: string; field: string; from: string }[];
    /** Set when the user must decide (the plan's choice is applied only with --accept-decisions). */
    decision?: string;
}
interface MergePlan {
    groups: MergeGroup[];
    /**
     * Each BOM / work order to rewrite, ONCE, with every group's renames: a
     * document linking to records of several groups gets one write (written
     * per group, each would undo the one before; 2026-12-05).
     */
    rewrites: {
        boms: { id: string; parts: Rec[] }[];
        workOrders: { id: string; parts: Rec[]; cncGroups: Rec[] }[];
    };
    /** Parts whose catalogKey is set or changed / removed after the merge. */
    catalogKeys: { set: { id: string; catalogKey: string }[]; unset: string[] };
}

/** The plan, from every part, BOM and work order. Pure: reads nothing, writes nothing. */
export function planMerge(input: { parts: Rec[]; boms: Rec[]; workOrders: Rec[] }): MergePlan {
    const { parts, boms, workOrders } = input;
    const bomsUsing = new Map<string, Rec[]>();
    for (const bom of boms) for (const item of bom.parts ?? []) bomsUsing.set(item.partID, [...(bomsUsing.get(item.partID) ?? []), bom]);
    const ordersUsing = new Map<string, Rec[]>();
    for (const order of workOrders) {
        const ids = new Set<string>([...(order.parts ?? []).map((l: Rec) => l.partID), ...(order.cncGroups ?? []).flatMap((g: Rec) => g.partIDs ?? [])]);
        for (const id of ids) ordersUsing.set(id, [...(ordersUsing.get(id) ?? []), order]);
    }
    const summary = (part: Rec): RecordSummary => ({
        id: part.id, name: part.name, updatedAt: part.updatedAt ? new Date(part.updatedAt).toISOString() : undefined,
        onshapeKey: keyOf(part.onshapeID) || part.id,
        usedBy: {
            boms: [...new Set((bomsUsing.get(part.id) ?? []).map((b) => b.catalogNumber || b.name || b.id))],
            workOrders: [...new Set((ordersUsing.get(part.id) ?? []).map((o) => `${o.name || o.id}${o.deletion ? " (deleted)" : ""}`))],
        },
    });
    const used = (part: Rec) => bomsUsing.has(part.id) || (ordersUsing.get(part.id) ?? []).some((o) => !o.deletion);

    const byKey = new Map<string, Rec[]>();
    for (const part of parts) {
        const key = catalogKeyOf(part);
        if (key) byKey.set(key, [...(byKey.get(key) ?? []), part]);
    }
    const removedIds = new Set<string>();
    /** Every removed id -> the id kept in its place. */
    const keptFor = new Map<string, string>();
    const groups: MergeGroup[] = [];
    for (const [catalogKey, records] of [...byKey].sort(([a], [b]) => a.localeCompare(b))) {
        if (records.length < 2) continue;
        const sorted = [...records].sort(newestFirst);
        const usedOnes = sorted.filter(used);
        const keep = usedOnes[0] ?? sorted[0];
        const others = sorted.filter((p) => p !== keep);
        others.forEach((p) => { removedIds.add(p.id); keptFor.set(p.id, keep.id); });
        const otherIds = new Set(others.map((p) => p.id));
        const decisions: string[] = [];
        if (usedOnes.length > 1) decisions.push(`${usedOnes.length} of these records are used; the newest is kept and the others' links move to it`);

        const fill: MergeGroup["fill"] = [];
        for (const field of FILLABLE) {
            if (!empty(keep[field])) continue;
            const source = others.find((p) => !empty(p[field]));
            if (source) fill.push({ field, value: source[field], from: source.id });
        }

        const bomRewrites: MergeGroup["bomRewrites"] = [];
        for (const bom of boms) {
            const from = (bom.parts ?? []).map((i: Rec) => i.partID).filter((id: string) => otherIds.has(id));
            if (from.length) bomRewrites.push({ id: bom.id, name: bom.catalogNumber || bom.name, from });
        }

        const workOrderRewrites: MergeGroup["workOrderRewrites"] = [];
        for (const order of workOrders) {
            const lines: Rec[] = order.parts ?? [];
            const cnc: Rec[] = order.cncGroups ?? [];
            const touched = lines.some((l) => otherIds.has(l.partID)) || cnc.some((g) => (g.partIDs ?? []).some((id: string) => otherIds.has(id)));
            if (!touched) continue;
            const ids = lines.map((l) => (otherIds.has(l.partID) ? keep.id : l.partID));
            if (new Set(ids).size !== ids.length) decisions.push(`work order ${workOrderLabel(order)} lists more than one of these records (two lines would become one)`);
            workOrderRewrites.push({
                id: order.id, name: order.name, deleted: !!order.deletion,
                from: [...new Set([...lines.map((l) => l.partID), ...cnc.flatMap((g) => g.partIDs ?? [])].filter((id) => otherIds.has(id)))],
            });
        }

        groups.push({
            catalogKey, keep: summary(keep), remove: others.map(summary), fill, bomRewrites, workOrderRewrites,
            filesToTrash: [], ...(decisions.length ? { decision: decisions.join("; ") } : {}),
        });
    }

    // The rewrites: each document once, with all the renames.
    const rename = (id: string) => keptFor.get(id) ?? id;
    const rewrites: MergePlan["rewrites"] = { boms: [], workOrders: [] };
    for (const bom of boms) {
        const items: Rec[] = bom.parts ?? [];
        if (!items.some((i) => keptFor.has(i.partID))) continue;
        const merged: Rec[] = [];
        for (const item of items) {
            const partID = rename(item.partID);
            const same = merged.find((m) => m.partID === partID);
            if (same) same.quantity = (same.quantity ?? 1) + (item.quantity ?? 1);
            else merged.push({ ...item, partID });
        }
        rewrites.boms.push({ id: bom.id, parts: merged });
    }
    for (const order of workOrders) {
        const lines: Rec[] = order.parts ?? [];
        const cnc: Rec[] = order.cncGroups ?? [];
        if (!lines.some((l) => keptFor.has(l.partID)) && !cnc.some((g) => (g.partIDs ?? []).some((id: string) => keptFor.has(id)))) continue;
        rewrites.workOrders.push({
            id: order.id,
            parts: lines.map((l) => (keptFor.has(l.partID) ? { ...l, partID: rename(l.partID) } : l)),
            cncGroups: cnc.map((g) => ({ ...g, partIDs: [...new Set((g.partIDs ?? []).map(rename))] })),
        });
    }

    // Files of removed records that no remaining part or BOM (or a fill) uses.
    const inUse = new Set<string>();
    for (const record of [...parts.filter((p) => !removedIds.has(p.id)), ...boms]) {
        for (const field of FILE_FIELDS) if (!empty(record[field])) inUse.add(record[field]);
    }
    for (const group of groups) for (const f of group.fill) if ((FILE_FIELDS as readonly string[]).includes(f.field)) inUse.add(String(f.value));
    for (const group of groups) {
        for (const removed of group.remove) {
            const part = parts.find((p) => p.id === removed.id)!;
            for (const field of FILE_FIELDS) {
                const fileId = part[field];
                if (empty(fileId) || inUse.has(fileId) || group.filesToTrash.some((f) => f.fileId === fileId)) continue;
                group.filesToTrash.push({ fileId, field, from: removed.id });
            }
        }
    }

    const set: MergePlan["catalogKeys"]["set"] = [];
    const unset: string[] = [];
    for (const part of parts) {
        if (removedIds.has(part.id)) continue;
        const key = catalogKeyOf(part);
        if (key && part.catalogKey !== key) set.push({ id: part.id, catalogKey: key });
        if (!key && part.catalogKey !== undefined) unset.push(part.id);
    }
    return { groups, rewrites, catalogKeys: { set, unset } };
}

/** The plan as text for a person. */
export function describePlan(plan: MergePlan): string {
    const lines: string[] = [];
    lines.push(`${plan.groups.length} catalog number(s) on more than one made part.`);
    for (const g of plan.groups) {
        lines.push("", `${g.catalogKey}${g.decision ? `  ** NEEDS A DECISION: ${g.decision}` : ""}`);
        const used = (s: RecordSummary) => [...s.usedBy.boms.map((b) => `BOM ${b}`), ...s.usedBy.workOrders.map((w) => `work order ${w}`)].join(", ") || "not used";
        lines.push(`  keep    ${g.keep.id}  "${g.keep.name ?? ""}"  saved ${g.keep.updatedAt ?? "?"}  (${used(g.keep)})`);
        for (const r of g.remove) lines.push(`  remove  ${r.id}  "${r.name ?? ""}"  saved ${r.updatedAt ?? "?"}  (${used(r)})`);
        for (const f of g.fill) lines.push(`  fill    ${f.field} = ${JSON.stringify(f.value)} (from ${f.from})`);
        for (const b of g.bomRewrites) lines.push(`  BOM     ${b.name ?? b.id}: links ${b.from.join(", ")} -> kept id`);
        for (const w of g.workOrderRewrites) lines.push(`  order   ${w.name ?? w.id}${w.deleted ? " (deleted)" : ""} [${w.id}]: links ${w.from.join(", ")} -> kept id`);
        for (const f of g.filesToTrash) lines.push(`  trash   ${f.field} ${f.fileId} (of ${f.from})`);
    }
    const rewrites = plan.rewrites.boms.length + plan.rewrites.workOrders.length;
    const files = plan.groups.reduce((n, g) => n + g.filesToTrash.length, 0);
    lines.push("", `Totals: ${plan.groups.reduce((n, g) => n + g.remove.length, 0)} records removed, ${rewrites} BOM(s) / work order(s) rewritten (once each), `
        + `${files} Drive file(s) to trash (with --apply-files), catalogKey set on ${plan.catalogKeys.set.length} part(s), removed from ${plan.catalogKeys.unset.length}.`);
    const open = plan.groups.filter((g) => g.decision).length;
    lines.push(open ? `${open} group(s) need a decision: --apply refuses without --accept-decisions.` : "No group needs a decision.");
    return lines.join("\n");
}

/** What applying needs (the models and services; replaceable in tests). */
export interface ApplyDeps {
    Part: { updateOne: (q: Rec, u: Rec) => Promise<unknown>; deleteOne: (q: Rec) => Promise<unknown>; bulkWrite: (ops: Rec[]) => Promise<unknown>; collection: { createIndex: (key: Rec, options: Rec) => Promise<unknown> } };
    Bom: { updateOne: (q: Rec, u: Rec) => Promise<unknown> };
    WorkOrder: { updateOne: (q: Rec, u: Rec) => Promise<unknown> };
    /** Writes one audit entry (awaited, so the script doesn't end before it's saved). */
    audit: (entry: { action: string; collection: "part"; recordId: string; recordName?: string; before: Rec | null; after: Rec }) => Promise<unknown>;
    trash: (fileId: string) => Promise<void>;
    index: { key: Rec; options: Rec };
}

/**
 * Applies a plan. Refuses groups needing a decision unless accepted. Order:
 * links first (so nothing points at a deleted record), then fills, deletes,
 * catalogKeys, the unique index, and last the files (only when asked).
 */
export async function applyPlan(plan: MergePlan, parts: Rec[], deps: ApplyDeps, options: { acceptDecisions?: boolean; trashFiles?: boolean } = {}) {
    const open = plan.groups.filter((g) => g.decision);
    if (open.length && !options.acceptDecisions) throw new Error(`${open.length} group(s) need a decision (${open.map((g) => g.catalogKey).join(", ")}); run with --accept-decisions after the user agrees.`);
    for (const bom of plan.rewrites.boms) await deps.Bom.updateOne({ id: bom.id }, { $set: { parts: bom.parts } });
    for (const order of plan.rewrites.workOrders) await deps.WorkOrder.updateOne({ id: order.id }, { $set: { parts: order.parts, cncGroups: order.cncGroups } });
    for (const group of plan.groups) {
        if (group.fill.length) await deps.Part.updateOne({ id: group.keep.id }, { $set: Object.fromEntries(group.fill.map((f) => [f.field, f.value])) });
        for (const removed of group.remove) {
            const record = parts.find((p) => p.id === removed.id) ?? null;
            await deps.audit({ action: "merge", collection: "part", recordId: removed.id, recordName: removed.name, before: record, after: { mergedInto: group.keep.id } });
            await deps.Part.deleteOne({ id: removed.id });
        }
    }
    const ops = [
        ...plan.catalogKeys.set.map(({ id, catalogKey }) => ({ updateOne: { filter: { id }, update: { $set: { catalogKey } } } })),
        ...plan.catalogKeys.unset.map((id) => ({ updateOne: { filter: { id }, update: { $unset: { catalogKey: "" } } } })),
    ];
    if (ops.length) await deps.Part.bulkWrite(ops);
    await deps.Part.collection.createIndex(deps.index.key, deps.index.options);
    const trashed: string[] = [];
    if (options.trashFiles) {
        for (const group of plan.groups) for (const file of group.filesToTrash) {
            await deps.trash(file.fileId);
            trashed.push(file.fileId);
        }
    }
    return { merged: plan.groups.length, removed: plan.groups.reduce((n, g) => n + g.remove.length, 0), trashed };
}

async function main() {
    const args = new Set(process.argv.slice(2));
    const apply = args.has("--apply");
    const mongoose = (await import("mongoose")).default;
    // Reading must not change the database: no index builds, no collections created.
    mongoose.set("autoIndex", false);
    mongoose.set("autoCreate", false);
    const { MONGODB_URI } = await import("../config");
    if (!MONGODB_URI) throw new Error("MONGODB_URI is not set.");
    await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 10_000, autoIndex: false, autoCreate: false });
    try {
        const { default: Part, CATALOG_KEY_INDEX } = await import("../models/Part");
        const { default: Bom } = await import("../models/Bom");
        const { default: WorkOrder } = await import("../models/WorkOrder");
        const [parts, boms, workOrders] = await Promise.all([
            Part.find({}).lean<Rec[]>(),
            Bom.find({}, { id: 1, name: 1, catalogNumber: 1, parts: 1, avatarID: 1, driveFileId: 1 }).lean<Rec[]>(),
            // Deleted (hidden) work orders too: a restore must find its links.
            WorkOrder.find({}, { id: 1, serialNumber: 1, name: 1, parts: 1, cncGroups: 1, deletion: 1 }).lean<Rec[]>(),
        ]);
        const plan = planMerge({ parts, boms, workOrders });
        console.log(args.has("--json") ? JSON.stringify(plan, null, 2) : describePlan(plan));
        console.log(`\n(read ${parts.length} parts, ${boms.length} BOMs, ${workOrders.length} work orders)`);
        if (!apply) {
            console.log("Dry run: nothing was written. Run with --apply to merge.");
            return;
        }
        const { diffRecords } = await import("../services/records/audit");
        const { default: AuditEntry } = await import("../models/AuditEntry");
        const { drive } = await import("../services/drive/driveClient");
        const result = await applyPlan(plan, parts, {
            Part: Part as any, Bom: Bom as any, WorkOrder: WorkOrder as any,
            // Like a delete's entry: every field of the removed record (before), and mergedInto (after).
            audit: ({ before, after, ...entry }) => AuditEntry.create({ who: "admin script", via: "script", ...entry, changes: diffRecords(before, after) }),
            trash: (fileId) => drive.deleteFile(fileId),
            index: { key: CATALOG_KEY_INDEX.key, options: CATALOG_KEY_INDEX.options },
        }, { acceptDecisions: args.has("--accept-decisions"), trashFiles: args.has("--apply-files") });
        console.log(`Applied: ${JSON.stringify(result)}`);
    } finally {
        await mongoose.disconnect();
    }
}

if (process.argv[1] && /mergeCatalogDuplicates\.ts$/.test(process.argv[1].replace(/\\/g, "/"))) {
    main().catch((err) => {
        console.error(err);
        process.exitCode = 1;
    });
}
