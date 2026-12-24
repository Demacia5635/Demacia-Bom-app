/**
 * The cleanup after a publish (and the /orphans delete) must not delete a part
 * record a work order still points at: its stored line (status, quantities)
 * would be left pointing at nothing. Kept until no work order uses it.
 */
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
});

type Rec = Record<string, any>;
let parts: Rec[] = [];
let boms: Rec[] = [];
let orders: Rec[] = [];
let trashed: string[] = [];
let deleteUnusedParts: typeof import("../../../../server/controllers/parts/orphanParts").deleteUnusedParts;
let getOrphanParts: typeof import("../../../../server/controllers/parts/orphanParts").getOrphanParts;

const matchOrder = (o: Rec, q: Rec) => q.$or.some((c: Rec) =>
    ("parts.partID" in c && (o.parts ?? []).some((l: Rec) => l.partID === c["parts.partID"]))
    || ("cncGroups.partIDs" in c && (o.cncGroups ?? []).some((g: Rec) => (g.partIDs ?? []).includes(c["cncGroups.partIDs"]))));

beforeAll(async () => {
    const Part = (await import("../../../../server/models/Part")).default as any;
    Part.find = () => ({ lean: async () => structuredClone(parts) });
    Part.findOneAndDelete = (q: Rec) => ({
        lean: async () => {
            const i = parts.findIndex((p) => p.id === q.id);
            return i < 0 ? null : parts.splice(i, 1)[0];
        },
    });
    const Bom = (await import("../../../../server/models/Bom")).default as any;
    Bom.find = () => ({ lean: async () => structuredClone(boms) });
    Bom.findOne = (q: Rec) => ({
        lean: async () => boms.find((b) => (q.id ? b.id === q.id : (b.parts ?? []).some((l: Rec) => l.partID === q["parts.partID"]))) ?? null,
    });
    const WorkOrder = (await import("../../../../server/models/WorkOrder")).default as any;
    WorkOrder.findOne = (q: Rec) => ({ lean: async () => orders.find((o) => matchOrder(o, q)) ?? null });
    WorkOrder.find = () => ({ lean: async () => structuredClone(orders) });
    ((await import("../../../../server/models/AuditEntry")).default as any).create = async (a: Rec) => a;
    ((await import("../../../../server/models/Event")).default as any).create = async (e: Rec) => e;
    const { drive } = await import("../../../../server/services/drive/driveClient");
    Object.assign(drive, { isInTeamFolders: async () => true, deleteFile: async (id: string) => { trashed.push(id); } });
    ({ deleteUnusedParts, getOrphanParts } = await import("../../../../server/controllers/parts/orphanParts"));
});

beforeEach(() => {
    parts = [
        { id: "free", name: "Unused", avatarID: "fileFree000000000001" },
        { id: "inOrder", name: "Hex nut M4", avatarID: "fileOrder00000000001" },
        { id: "inCnc", name: "Plate", avatarID: "fileCnc0000000000001" },
        { id: "inBom", name: "Shaft" },
    ];
    boms = [{ id: "bom1", name: "Gearbox", parts: [{ partID: "inBom", quantity: 1 }] }];
    orders = [
        { id: "wo1", name: "2714-0000", parts: [{ partID: "inOrder", statusCode: "Finished Manufacturing" }] },
        { id: "wo2", name: "Hidden", deletion: { at: new Date() }, cncGroups: [{ partIDs: ["inCnc"] }] },
    ];
    trashed = [];
});

describe("deleteUnusedParts keeps parts a work order uses", () => {
    it("deletes only the part no BOM and no work order uses; the others are refused with the reason", async () => {
        const result = await deleteUnusedParts(["free", "inOrder", "inCnc", "inBom"], "Dana", "[part cleanup after publish test]");
        expect(result.deleted.map((d) => d.id)).toEqual(["free"]);
        expect(result.refused).toEqual([
            { id: "inOrder", reason: "is used by work order 2714-0000 (wo1)" },
            { id: "inCnc", reason: "is used by work order Hidden (wo2)" },
            { id: "inBom", reason: "is used by assembly Gearbox (bom1)" },
        ]);
        expect(parts.map((p) => p.id)).toEqual(["inOrder", "inCnc", "inBom"]);
        // Only the deleted part's file goes to Drive's trash.
        expect(trashed).toEqual(["fileFree000000000001"]);
    });
    it("once no work order uses it, the next cleanup deletes it", async () => {
        orders[0].parts = [];
        const result = await deleteUnusedParts(["inOrder"], "Dana", "[part cleanup after publish test]");
        expect(result.deleted.map((d) => d.id)).toEqual(["inOrder"]);
    });
});

describe("GET /db/part/orphans matches the delete", () => {
    it("leaves out parts a work order uses (lines or a hidden order's CNC group), as well as BOM-used ones", async () => {
        let body: Rec[] = [];
        const res: any = { status: () => res, json: (v: Rec[]) => { body = v; return res; } };
        await getOrphanParts({} as any, res, (err: unknown) => { throw err; });
        expect(body.map((p) => p.id)).toEqual(["free"]);
        expect(body[0].filesToTrash).toBe(1);
    });
});
