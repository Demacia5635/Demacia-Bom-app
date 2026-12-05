/** Copying a deleted work order's progress into the live one: forward only. */
import { describe, expect, it } from "vitest";
import { describeProgressPlan, planProgressCopy, progressOf } from "../../../../server/scripts/copyWorkOrderProgress";

type Rec = Record<string, any>;
const parts = new Map<string, Rec>([
    ["NEW1", { id: "NEW1", name: "Part 13", catalogNumber: "2710-3004" }],
    ["NEW2", { id: "NEW2", name: "Part 14", catalogNumber: "2710-3005" }],
    ["P3", { id: "P3", name: "Plate", catalogNumber: "2710-3001" }],
    ["P4", { id: "P4", name: "Spacer" }],
]);
const renamed = new Map([["OLD1", "NEW1"], ["OLD2", "NEW2"]]);

describe("progressOf", () => {
    it("ranks statuses (old numeric codes too), Priority Finished as finished, Untracked as none", () => {
        expect(progressOf({ statusCode: "CATNUM Written" })).toBe(0);
        expect(progressOf({ statusCode: 0 })).toBe(1); // read as In Planning, like the website
        expect(progressOf({ statusCode: "To buy" })).toBe(1);
        expect(progressOf({ statusCode: "Manufacturing approved" })).toBe(2);
        expect(progressOf({ statusCode: 3 })).toBe(3);
        expect(progressOf({ statusCode: "Finished Manufacturing" })).toBe(4);
        expect(progressOf({ statusCode: "Finished" })).toBe(4);
        expect(progressOf({ statusCode: "In Planning", Priority: "Finished" })).toBe(4);
        expect(progressOf({ statusCode: "Untracked" })).toBeNull();
        expect(progressOf({ statusCode: "Something else" })).toBeNull();
    });
});

describe("planProgressCopy", () => {
    const source = {
        id: "S", name: "2710-3000 climb", deletion: { state: "deleted" }, parts: [
            { partID: "OLD1", statusCode: "Finished Manufacturing", quantityMade: 2 },
            { partID: "OLD2", statusCode: "Manufacturing approved" },
            { partID: "P3", statusCode: "In manufacturing" },
            { partID: "P4", statusCode: "Manufacturing approved" },
            { partID: "GONE", statusCode: "Finished Manufacturing" },
            { partID: "P5", statusCode: "Untracked" },
        ],
    };
    const target = {
        id: "T", name: "2710-3000 climb", parts: [
            { partID: "NEW1", statusCode: "In manufacturing" },
            { partID: "NEW2", statusCode: "Finished Manufacturing" },
            { partID: "P3", statusCode: 0 },
            { partID: "P4", statusCode: "Untracked" },
        ],
    };
    const plan = planProgressCopy(source, target, renamed, parts);
    it("moves lines forward through the merge's id mapping, with any larger made count", () => {
        expect(plan.changes.map((c) => [c.partID, c.from.status, c.to.status, c.set])).toEqual([
            ["NEW1", "In manufacturing", "Finished Manufacturing", { statusCode: "Finished Manufacturing", quantityMade: 2 }],
            ["P3", "In Planning", "In manufacturing", { statusCode: "In manufacturing" }],
        ]);
    });
    it("never moves a line backwards", () => {
        expect(plan.changes.find((c) => c.partID === "NEW2")).toBeUndefined();
    });
    it("leaves Untracked lines and missing lines alone, and says so", () => {
        expect(plan.skipped).toEqual([
            { partID: "P4", name: "Spacer", reason: "live line is Untracked (source: Manufacturing approved)" },
            { partID: "GONE", name: undefined, reason: "the live work order has no line for this part" },
        ]);
    });
    it("copies a Finished priority with the status", () => {
        const p = planProgressCopy(
            { parts: [{ partID: "P3", statusCode: "In Planning", Priority: "Finished" }] },
            { parts: [{ partID: "P3", statusCode: "Manufacturing approved", Priority: "High" }] }, new Map(), parts);
        expect(p.changes[0].set).toEqual({ statusCode: "In Planning", Priority: "Finished" });
    });
    it("describes the plan for a person", () => {
        const text = describeProgressPlan(plan, source, target);
        expect(text).toContain("2710-3004 Part 13: In manufacturing -> Finished Manufacturing, made 2");
        expect(text).toContain("(deleted)");
    });
});
