/**
 * One-time: copies progress from one work order to another, line by line,
 * only where the source is AHEAD. Never moves a line backwards. Made for
 * 2710-3000 (2026-12-05): after Onshape re-keyed its parts, the work order was
 * deleted and made again, and the progress stayed in the deleted one (the
 * user's decision: copy it over).
 *
 * Lines are matched by part id. Source lines that point at a record the
 * catalog-number merge removes (scripts/mergeCatalogDuplicates.ts) are
 * matched through that merge's plan, so the dry run works before the merge
 * too; run --apply after it.
 *
 * Progress, in order (website: workOrderOptions.ts, MADE_STATUSES then
 * BOUGHT_STATUSES): CATNUM Written < In Planning = To buy < Manufacturing
 * approved < In manufacturing < Finished Manufacturing = Finished; Priority
 * "Finished" counts as finished. "Untracked" isn't progress: a line that's
 * Untracked on either side is left alone. A larger quantityMade is copied.
 *
 * Usage (from server/, with the database's .env):
 *   npx tsx scripts/copyWorkOrderProgress.ts --from <workOrderId> --to <workOrderId>           dry run
 *   npx tsx scripts/copyWorkOrderProgress.ts --from <id> --to <id> --apply
 * Each changed line gets an audit entry and a workOrder.part event, like an
 * edit on the website, by "admin script".
 */
import { statusName } from "../controllers/workOrders/workOrderSummary";
import { planMerge } from "./mergeCatalogDuplicates";

type Rec = Record<string, any>;

const RANK: Record<string, number> = {
    "CATNUM Written": 0,
    "In Planning": 1,
    "To buy": 1,
    "Manufacturing approved": 2,
    "In manufacturing": 3,
    "Finished Manufacturing": 4,
    Finished: 4,
};

/** A line's progress (0-4), or null when it isn't tracked or its status is unknown. */
export function progressOf(line: Rec | undefined): number | null {
    if (!line) return null;
    const status = statusName(line.statusCode);
    if (status === "Untracked") return null;
    const rank = RANK[status];
    if (rank === undefined) return null;
    return line.Priority === "Finished" ? 4 : rank;
}

export interface ProgressChange {
    partID: string;
    sourcePartID: string;
    name?: string;
    catalogNumber?: string;
    from: { status: string; priority?: string; quantityMade?: number };
    to: { status: string; priority?: string; quantityMade?: number };
    /** The fields written: statusCode, Priority, quantityMade. */
    set: Rec;
}
export interface ProgressPlan {
    changes: ProgressChange[];
    skipped: { partID: string; name?: string; reason: string }[];
}

/**
 * What to copy from `source` into `target`. `renamed` maps ids the merge
 * removes to the ids it keeps; `parts` names the lines.
 */
export function planProgressCopy(source: Rec, target: Rec, renamed: Map<string, string>, parts: Map<string, Rec>): ProgressPlan {
    const targetLines = new Map<string, Rec>((target.parts ?? []).map((l: Rec) => [l.partID, l]));
    const changes: ProgressChange[] = [];
    const skipped: ProgressPlan["skipped"] = [];
    for (const line of source.parts ?? []) {
        const partID = renamed.get(line.partID) ?? line.partID;
        const part = parts.get(partID);
        const label = part?.name;
        const live = targetLines.get(partID);
        const ahead = progressOf(line);
        if (ahead === null) continue; // nothing tracked in the source
        if (!live) {
            skipped.push({ partID, name: label, reason: "the live work order has no line for this part" });
            continue;
        }
        const now = progressOf(live);
        const set: Rec = {};
        if (now === null) {
            if (statusName(live.statusCode) === "Untracked") skipped.push({ partID, name: label, reason: `live line is Untracked (source: ${statusName(line.statusCode)})` });
            continue;
        }
        if (ahead > now) {
            set.statusCode = statusName(line.statusCode);
            if (line.Priority === "Finished" && live.Priority !== "Finished") set.Priority = "Finished";
        }
        const made = Number(line.quantityMade);
        if (Number.isFinite(made) && made > (Number(live.quantityMade) || 0)) set.quantityMade = made;
        if (Object.keys(set).length === 0) continue;
        changes.push({
            partID, sourcePartID: line.partID, name: label, catalogNumber: part?.catalogNumber,
            from: { status: statusName(live.statusCode), priority: live.Priority, quantityMade: live.quantityMade },
            to: {
                status: set.statusCode ?? statusName(live.statusCode),
                priority: set.Priority ?? live.Priority,
                quantityMade: set.quantityMade ?? live.quantityMade,
            },
            set,
        });
    }
    return { changes, skipped };
}

export function describeProgressPlan(plan: ProgressPlan, source: Rec, target: Rec): string {
    const lines = [
        `Copy progress from "${source.name}" [${source.id}]${source.deletion ? " (deleted)" : ""} to "${target.name}" [${target.id}]${target.deletion ? " (deleted)" : ""}:`,
        `${plan.changes.length} line(s) to move forward.`,
    ];
    const show = (s: ProgressChange["from"]) => [s.status, s.priority === "Finished" ? "priority Finished" : "", s.quantityMade !== undefined ? `made ${s.quantityMade}` : ""].filter(Boolean).join(", ");
    for (const c of plan.changes) lines.push(`  ${[c.catalogNumber, c.name].filter(Boolean).join(" ") || c.partID}: ${show(c.from)} -> ${show(c.to)}`);
    if (plan.skipped.length) {
        lines.push(`${plan.skipped.length} line(s) left alone:`);
        for (const s of plan.skipped) lines.push(`  ${s.name ?? s.partID}: ${s.reason}`);
    }
    return lines.join("\n");
}

async function main() {
    const argv = process.argv.slice(2);
    const arg = (name: string) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
    const from = arg("--from"), to = arg("--to"), apply = argv.includes("--apply");
    if (!from || !to || from === to) throw new Error("Usage: --from <workOrderId> --to <workOrderId> [--apply]");
    const mongoose = (await import("mongoose")).default;
    mongoose.set("autoIndex", false);
    mongoose.set("autoCreate", false);
    const { MONGODB_URI } = await import("../config");
    if (!MONGODB_URI) throw new Error("MONGODB_URI is not set.");
    await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 10_000, autoIndex: false, autoCreate: false });
    try {
        const { default: Part } = await import("../models/Part");
        const { default: Bom } = await import("../models/Bom");
        const { default: WorkOrder } = await import("../models/WorkOrder");
        const [allParts, boms, orders] = await Promise.all([
            Part.find({}).lean<Rec[]>(),
            Bom.find({}, { id: 1, name: 1, catalogNumber: 1, parts: 1, avatarID: 1, driveFileId: 1 }).lean<Rec[]>(),
            WorkOrder.find({}, { id: 1, name: 1, parts: 1, cncGroups: 1, deletion: 1 }).lean<Rec[]>(),
        ]);
        const source = orders.find((o) => o.id === from);
        const target = orders.find((o) => o.id === to);
        if (!source || !target) throw new Error(`Work order ${!source ? from : to} not found.`);
        // Ids the catalog-number merge removes -> the ids it keeps (none once it ran).
        const renamed = new Map<string, string>();
        for (const g of planMerge({ parts: allParts, boms, workOrders: orders }).groups) for (const r of g.remove) renamed.set(r.id, g.keep.id);
        const plan = planProgressCopy(source, target, renamed, new Map(allParts.map((p) => [p.id, p])));
        console.log(describeProgressPlan(plan, source, target));
        if (!apply) {
            console.log("\nDry run: nothing was written. Run with --apply (after the merge) to copy.");
            return;
        }
        if (renamed.size) throw new Error("Run scripts/mergeCatalogDuplicates.ts --apply first: the source still points at records it removes.");
        const { diffRecords } = await import("../services/records/audit");
        const { default: AuditEntry } = await import("../models/AuditEntry");
        const { default: Event } = await import("../models/Event");
        const who = "admin script";
        for (const c of plan.changes) {
            const now = new Date();
            const before = (target.parts ?? []).find((l: Rec) => l.partID === c.partID);
            const set = Object.fromEntries(Object.entries({ ...c.set, updatedBy: who, updatedAt: now }).map(([k, v]) => [`parts.$.${k}`, v]));
            await WorkOrder.updateOne({ id: to, "parts.partID": c.partID }, { $set: set });
            await AuditEntry.create({
                who, via: "script", action: "update", collection: "workOrder", recordId: to, recordName: target.name,
                changes: diffRecords({ ...before }, { ...before, ...c.set }).filter((x) => x.field !== "partID").map((x) => ({ ...x, field: `parts[${c.partID}].${x.field}` })),
            });
            const fieldChanges = Object.keys(c.set).map((field) => ({ field, label: field === "statusCode" ? "status" : field === "Priority" ? "priority" : field, from: before?.[field] ?? null, to: c.set[field] }));
            const label = [c.catalogNumber, c.name].filter(Boolean).join(" ") || c.partID;
            await Event.create({
                kind: "workOrder.part", who, record: { kind: "workOrder", id: to, name: target.name },
                message: `${who} changed ${label} in work order ${target.name}: ` + fieldChanges.map((f) => `${f.label} ${f.from ?? "–"} → ${f.to ?? "–"}`).join(", ")
                    + ` (progress copied from the deleted work order ${source.name})`,
                details: { partID: c.partID, fields: Object.keys(c.set), partName: c.name, catalogNumber: c.catalogNumber, changes: fieldChanges, copiedFrom: from },
            });
        }
        console.log(`\nApplied: ${plan.changes.length} line(s) updated.`);
    } finally {
        await mongoose.disconnect();
    }
}

if (process.argv[1] && /copyWorkOrderProgress\.ts$/.test(process.argv[1].replace(/\\/g, "/"))) {
    main().catch((err) => {
        console.error(err);
        process.exitCode = 1;
    });
}
