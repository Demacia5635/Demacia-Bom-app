/**
 * The one-time merge of made parts saved twice with the same catalog number:
 * the plan (pure) and its application (against stand-in models).
 */
import { describe, expect, it } from "vitest";
import { applyPlan, describePlan, planMerge, type ApplyDeps } from "../../../../server/scripts/mergeCatalogDuplicates";

type Rec = Record<string, any>;
const old = { id: "OLD", name: "Part 13", catalogNumber: "2710-3004", avatarID: "img-old", stlLink: "stl-old", comments: "keep me", updatedAt: "2026-12-02" };
const used = { id: "NEW", name: "Part 13", catalogNumber: " 2710-3004", avatarID: "img-new", updatedAt: "2026-12-03" };
const single = { id: "ONE", name: "Plate", catalogNumber: "2710-3001", updatedAt: "2026-12-01" };
const bought = [
    { id: "K1", catalogNumber: "WCP-0941", isStandardContent: true, catalogKey: "WCP-0941" },
    { id: "K2", catalogNumber: "WCP-0941", isStandardContent: true },
];
const bom = { id: "B", catalogNumber: "2710-3000", parts: [{ partID: "NEW", quantity: 2 }, { partID: "ONE", quantity: 1 }] };

describe("planMerge", () => {
    it("keeps the used record, removes the other, fills empty fields, trashes only unused files", () => {
        const plan = planMerge({ parts: [old, used, single, ...bought], boms: [bom], workOrders: [] });
        expect(plan.groups).toHaveLength(1);
        const [g] = plan.groups;
        expect(g.catalogKey).toBe("2710-3004");
        expect(g.keep).toMatchObject({ id: "NEW", usedBy: { boms: ["2710-3000"], workOrders: [] } });
        expect(g.remove.map((r) => r.id)).toEqual(["OLD"]);
        expect(g.fill).toEqual([
            { field: "comments", value: "keep me", from: "OLD" },
            { field: "stlLink", value: "stl-old", from: "OLD" },
        ]);
        // img-old is unused once OLD goes; stl-old moves to NEW, so it stays.
        expect(g.filesToTrash).toEqual([{ fileId: "img-old", field: "avatarID", from: "OLD" }]);
        expect(g.bomRewrites).toEqual([]);
        expect(g.decision).toBeUndefined();
        // Bought parts aren't merged and lose a stale catalogKey; made parts get theirs.
        expect(plan.catalogKeys.set).toEqual([{ id: "NEW", catalogKey: "2710-3004" }, { id: "ONE", catalogKey: "2710-3001" }]);
        expect(plan.catalogKeys.unset).toEqual(["K1"]);
    });
    it("keeps the newest when neither is used", () => {
        const [g] = planMerge({ parts: [old, used], boms: [], workOrders: [] }).groups;
        expect(g.keep.id).toBe("NEW");
    });
    it("moves links to the kept id, adding up an item listed twice", () => {
        const both = { id: "B2", parts: [{ partID: "OLD", quantity: 1 }, { partID: "NEW", quantity: 2 }] };
        const order = { id: "W", name: "Order", parts: [{ partID: "OLD", statusCode: "Done" }], cncGroups: [{ id: "g", partIDs: ["OLD", "ONE"] }] };
        const plan = planMerge({ parts: [old, used, single], boms: [both], workOrders: [order] });
        const [g] = plan.groups;
        expect(g.decision).toMatch(/2 of these records are used/);
        expect(g.bomRewrites).toEqual([{ id: "B2", name: undefined, from: ["OLD"] }]);
        expect(g.workOrderRewrites[0]).toMatchObject({ id: "W", from: ["OLD"] });
        expect(plan.rewrites.boms).toEqual([{ id: "B2", parts: [{ partID: "NEW", quantity: 3 }] }]);
        expect(plan.rewrites.workOrders).toEqual([{ id: "W", parts: [{ partID: "NEW", statusCode: "Done" }], cncGroups: [{ id: "g", partIDs: ["NEW", "ONE"] }] }]);
    });
    it("doesn't count deleted work orders as use, but rewrites their links", () => {
        const gone = { id: "W0", name: "Old order", deletion: { state: "deleted" }, parts: [{ partID: "OLD", statusCode: "Finished Manufacturing" }] };
        const [g] = planMerge({ parts: [old, used], boms: [bom], workOrders: [gone] }).groups;
        expect(g.decision).toBeUndefined();
        expect(g.keep.id).toBe("NEW");
        expect(g.remove[0].usedBy.workOrders).toEqual(["Old order (deleted)"]);
        expect(g.workOrderRewrites[0]).toMatchObject({ id: "W0", deleted: true, from: ["OLD"] });
    });
    it("rewrites a document linking to records of SEVERAL groups once, with every rename (the 2026-12-05 bug)", () => {
        const old2 = { id: "OLD2", name: "Part 14", catalogNumber: "2710-3005", updatedAt: "2026-12-02" };
        const used2 = { id: "NEW2", name: "Part 14", catalogNumber: "2710-3005", updatedAt: "2026-12-03" };
        const live = { id: "B", parts: [{ partID: "NEW", quantity: 1 }, { partID: "NEW2", quantity: 1 }] };
        const gone = {
            id: "W0", name: "Old order", deletion: { state: "deleted" },
            parts: [{ partID: "OLD", statusCode: "Finished Manufacturing" }, { partID: "OLD2", statusCode: "In manufacturing" }, { partID: "OTHER" }],
            cncGroups: [{ id: "g", partIDs: ["OLD", "OLD2"] }],
        };
        const plan = planMerge({ parts: [old, used, old2, used2], boms: [live], workOrders: [gone] });
        expect(plan.groups.map((g) => g.catalogKey)).toEqual(["2710-3004", "2710-3005"]);
        expect(plan.rewrites.workOrders).toEqual([{
            id: "W0",
            parts: [{ partID: "NEW", statusCode: "Finished Manufacturing" }, { partID: "NEW2", statusCode: "In manufacturing" }, { partID: "OTHER" }],
            cncGroups: [{ id: "g", partIDs: ["NEW", "NEW2"] }],
        }]);
    });
    it("asks for a decision when one work order lists both records", () => {
        const order = { id: "W", name: "Order", parts: [{ partID: "OLD" }, { partID: "NEW" }] };
        const [g] = planMerge({ parts: [old, used], boms: [], workOrders: [order] }).groups;
        expect(g.decision).toMatch(/work order Order lists more than one/);
    });
    it("describes the plan for a person", () => {
        const text = describePlan(planMerge({ parts: [old, used], boms: [bom], workOrders: [] }));
        expect(text).toContain("keep    NEW");
        expect(text).toContain("remove  OLD");
        expect(text).toContain("No group needs a decision.");
    });
});

describe("applyPlan", () => {
    const deps = () => {
        const calls: string[] = [];
        const log = (name: string) => async (...args: unknown[]) => { calls.push(`${name} ${JSON.stringify(args)}`); };
        const d: ApplyDeps = {
            Part: { updateOne: log("part.update"), deleteOne: log("part.delete"), bulkWrite: log("part.bulk"), collection: { createIndex: log("index") } },
            Bom: { updateOne: log("bom.update") },
            WorkOrder: { updateOne: log("order.update") },
            audit: log("audit"),
            trash: log("trash"),
            index: { key: { catalogKey: 1 }, options: { unique: true } },
        };
        return { d, calls };
    };
    it("rewrites links, fills, audits and deletes, sets catalogKeys, then builds the index; files only when asked", async () => {
        const both = { id: "B2", parts: [{ partID: "OLD", quantity: 1 }] };
        const parts: Rec[] = [old, used];
        // Both used (a decision, accepted): NEW is kept, B2's link moves to it.
        const plan = planMerge({ parts, boms: [bom, both], workOrders: [] });
        const { d, calls } = deps();
        const result = await applyPlan(plan, parts, d, { acceptDecisions: true });
        expect(calls.map((c) => c.split(" ")[0])).toEqual(["bom.update", "part.update", "audit", "part.delete", "part.bulk", "index"]);
        expect(calls[0]).toContain('"partID":"NEW","quantity":1');
        expect(calls[2]).toContain('"recordId":"OLD"');
        expect(calls[2]).toContain('"mergedInto":"NEW"');
        expect(result).toEqual({ merged: 1, removed: 1, trashed: [] });
        const again = deps();
        expect((await applyPlan(plan, parts, again.d, { acceptDecisions: true, trashFiles: true })).trashed).toEqual(["img-old"]);
    });
    it("writes a work order shared by two groups once, with both renames", async () => {
        const old2 = { id: "OLD2", catalogNumber: "2710-3005", updatedAt: "2026-12-02" };
        const used2 = { id: "NEW2", catalogNumber: "2710-3005", updatedAt: "2026-12-03" };
        const parts: Rec[] = [old, used, old2, used2];
        const gone = { id: "W0", deletion: { state: "deleted" }, parts: [{ partID: "OLD" }, { partID: "OLD2" }] };
        const plan = planMerge({ parts, boms: [{ id: "B", parts: [{ partID: "NEW" }, { partID: "NEW2" }] }], workOrders: [gone] });
        const { d, calls } = deps();
        await applyPlan(plan, parts, d);
        const orderWrites = calls.filter((c) => c.startsWith("order.update"));
        expect(orderWrites).toHaveLength(1);
        expect(orderWrites[0]).toContain('{"partID":"NEW"},{"partID":"NEW2"}');
    });
    it("refuses groups needing a decision unless accepted", async () => {
        const order = { id: "W", parts: [{ partID: "OLD" }, { partID: "NEW" }] };
        const plan = planMerge({ parts: [old, used], boms: [], workOrders: [order] });
        const { d, calls } = deps();
        await expect(applyPlan(plan, [old, used], d)).rejects.toThrow(/need a decision/);
        expect(calls).toEqual([]);
        await expect(applyPlan(plan, [old, used], d, { acceptDecisions: true })).resolves.toBeTruthy();
    });
});
