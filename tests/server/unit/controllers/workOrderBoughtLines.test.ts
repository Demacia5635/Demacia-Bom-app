/**
 * #44: work orders list Standard and Purchased items (parts, and
 * sub-assemblies bought whole) as bought lines; older records: the old hand
 * tick is Purchased, a vendor alone doesn't count.
 */
import { beforeAll, describe, expect, it } from "vitest";

type Rec = Record<string, any>;
const boms: Rec[] = [
    { id: "root", subAssemblies: [{ bomID: "kit", quantity: 1 }, { bomID: "oldKit", quantity: 1 }], parts: [
        { partID: "screw", quantity: 4 }, { partID: "motor", quantity: 1 }, { partID: "ticked", quantity: 1 },
        { partID: "vendor", quantity: 1 }, { partID: "plate", quantity: 2 },
    ] },
    { id: "kit", partType: "purchased", parts: [{ partID: "inside", quantity: 3 }] },
    { id: "oldKit", markedStandard: true, vendor: "AndyMark", parts: [{ partID: "gear", quantity: 2 }] },
];
const parts: Rec[] = [
    { id: "screw", isStandardContent: true },
    { id: "motor", partType: "purchased", isStandardContent: true, markedStandard: true },
    { id: "ticked", isStandardContent: true, markedStandard: true },
    { id: "vendor", vendor: "WCP" },
    { id: "plate", partType: "regular" },
    { id: "gear" },
];
let loadOrderLines: typeof import("../../../../server/controllers/workOrders/workOrderSummary").loadOrderLines;

beforeAll(async () => {
    const chain = (rows: Rec[]): any => ({ sort: () => chain(rows), lean: async () => rows });
    ((await import("../../../../server/models/WorkOrder")).default as any).find = () => chain([{ id: "wo", bomID: "root", parts: [] }]);
    ((await import("../../../../server/models/Bom")).default as any).find = (q: Rec) => chain(boms.filter((b) => q.id.$in.includes(b.id)));
    ((await import("../../../../server/models/Part")).default as any).find = (q: Rec) => chain(parts.filter((p) => q.id.$in.includes(p.id)));
    ({ loadOrderLines } = await import("../../../../server/controllers/workOrders/workOrderSummary"));
});

describe("bought lines in work orders", () => {
    it("are the Standard and Purchased ones", async () => {
        const [{ lines }] = (await loadOrderLines({})) as { lines: Rec[] }[];
        const purchased = Object.fromEntries(lines.map((l) => [l.partID, l.purchased]));
        expect(purchased).toEqual({
            kit: true, // a Purchased sub-assembly: one line, its insides not listed
            oldKit: true, // a hand-ticked kit: Purchased, one line
            screw: true, // older Onshape Standard Content: Standard
            motor: true,
            ticked: true, // the old hand tick: Purchased
            vendor: false,
            plate: false,
        });
        expect(lines.find((l) => l.partID === "kit")).toMatchObject({ status: "Untracked", method: "Purchased" });
    });
});
