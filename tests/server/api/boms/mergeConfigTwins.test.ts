/**
 * POST /api/admin/boms/merge-config-twins: old records of configured
 * sub-assemblies (untagged ID) merged into their tagged twins (panel 6.1.8's
 * configTag), after the panel's next publish relinked the parent. A dry run
 * unless { apply: true }; admin only. The models are in-memory fakes.
 */
import { mkdtempSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { serverMongoose } from "../../helpers/testApp";

// Loading the whole app can take well over the default 10 s hook limit on a busy machine.
vi.setConfig({ hookTimeout: 120_000, testTimeout: 60_000 });

type Rec = Record<string, any>;
const D = "0123456789abcdef01234567", W = "89abcdef0123456789abcdef";
const hex = (n: number) => String(n).padStart(24, "a");
/** An untagged record ID of element n. */
const oldId = (n: number) => `${D}_w_${W}_${hex(n)}_${hex(n + 50)}`;
/** configTag's shape: "_c" + 8 hex. */
const TAG = "_c1a2b3c4d", TAG2 = "_c9f8e7d6c";

const OLD = oldId(1), LINKED = oldId(2), TWO = oldId(3), KIT = oldId(4), BOTH = oldId(5);
const ROOT = oldId(9);

let db: { bom: Rec[]; part: Rec[]; workOrder: Rec[] };
let writes: string[] = [];
let trashed: string[] = [];
/** Runs once after the route loaded everything (to change the database between plan and apply). */
let afterLoad: (() => void) | null = null;

function seed() {
    db = {
        bom: [
            { id: ROOT, name: "Robot", catalogNumber: "9901-0001", subAssemblies: [{ bomID: OLD + TAG }, { bomID: LINKED }, { bomID: LINKED + TAG }], parts: [{ partID: KIT + TAG }] },
            { id: OLD, name: "Gearbox", catalogNumber: "9901-1000", description: "Old notes", engineer: "Noa", comments: "keep me", avatarID: "imgOldGearbox01", driveFileId: "imgOldGearbox01", subAssemblies: [], parts: [] },
            { id: OLD + TAG, name: "Gearbox", catalogNumber: "9901-1000", description: "", engineer: "Dana", subAssemblies: [], parts: [] },
            { id: LINKED, name: "Arm", subAssemblies: [], parts: [] },
            { id: LINKED + TAG, name: "Arm", subAssemblies: [], parts: [] },
            { id: TWO, name: "Wrist", subAssemblies: [], parts: [] },
            { id: TWO + TAG, name: "Wrist", subAssemblies: [], parts: [] },
            { id: TWO + TAG2, name: "Wrist", subAssemblies: [], parts: [] },
        ],
        part: [
            { id: KIT, name: "Planetary kit", catalogNumber: "9901-4000", markedStandard: true, partType: "purchased", price: 120, avatarID: "imgOldKit000001", stlLink: "stlOldKit000001" },
            { id: KIT + TAG, name: "Planetary kit", markedStandard: true, partType: "purchased", avatarID: "imgNewKit000001" },
            { id: BOTH, name: "Spacer kit", markedStandard: true, partType: "purchased" },
            { id: BOTH + TAG, name: "Spacer kit", markedStandard: true, partType: "purchased" },
        ],
        workOrder: [
            { id: "9901-wo-1", name: "Gearbox x2", bomID: OLD, parts: [] },
            { id: "9901-wo-2", name: "Kits", bomID: ROOT, parts: [{ partID: KIT, Priority: "High" }, { partID: "other" }], cncGroups: [{ partIDs: [KIT, "other"] }] },
            { id: "9901-wo-3", name: "Old order", bomID: OLD, parts: [], deletion: { deletedAt: new Date(0) } },
            { id: "9901-wo-4", name: "Spacers", parts: [{ partID: BOTH }, { partID: BOTH + TAG }] },
        ],
    };
}

/** The values at a dotted path, through arrays. */
const at = (doc: Rec, path: string): unknown[] =>
    path.split(".").reduce<unknown[]>((values, key) => values.flatMap((v: any) => (v == null ? [] : Array.isArray(v[key]) ? v[key] : [v[key]])), [doc]);
function matches(doc: Rec, filter: Rec): boolean {
    return Object.entries(filter).every(([key, want]) => {
        if (key === "$or") return (want as Rec[]).some((f) => matches(doc, f));
        return at(doc, key).some((v) => (want instanceof RegExp ? typeof v === "string" && want.test(v) : v === want));
    });
}
/** An in-memory stand-in for a model (the queries the route makes). */
function fakeModel(name: keyof typeof db, model: any) {
    const all = () => db[name];
    model.find = (filter: Rec = {}) => ({
        lean: async () => {
            const found = structuredClone(all().filter((d) => matches(d, filter)));
            if (Object.keys(filter).length === 0 && name === "workOrder" && afterLoad) { afterLoad(); afterLoad = null; }
            return found;
        },
    });
    model.findOne = (filter: Rec) => ({ lean: async () => structuredClone(all().find((d) => matches(d, filter)) ?? null) });
    model.updateOne = async (filter: Rec, update: Rec) => {
        const doc = all().find((d) => matches(d, filter));
        if (doc) Object.assign(doc, structuredClone(update.$set));
        writes.push(`${name} update ${filter.id}`);
        return {};
    };
    model.findOneAndDelete = (filter: Rec) => ({
        lean: async () => {
            const doc = all().find((d) => matches(d, filter));
            if (doc) db[name] = all().filter((d) => d !== doc);
            writes.push(`${name} delete ${filter.id}`);
            return doc ? structuredClone(doc) : null;
        },
    });
}

let server: Server;
let api = "";
let adminToken = "";
let memberToken = "";
let planConfigTwins: typeof import("../../../../server/controllers/admin/mergeConfigTwins").planConfigTwins;
let fillsFor: typeof import("../../../../server/controllers/admin/mergeConfigTwins").fillsFor;

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.ADMIN_EMAIL = "admin@example.com";
    process.env.ADMIN_SECRET = "a".repeat(32);
    const emails = join(mkdtempSync(join(tmpdir(), "emails-")), "allowed.csv");
    writeFileSync(emails, ["email,name", "member@example.com,Member", ""].join("\n"));
    process.env.ALLOWED_EMAILS_FILE = emails;
    const session = await import("../../../../server/services/auth/session");
    adminToken = session.createSession({ email: "admin@example.com", name: "Admin", role: "admin", client: "website" }).token;
    memberToken = session.createSession({ email: "member@example.com", name: "Member", role: "member", client: "website" }).token;
    fakeModel("bom", (await import("../../../../server/models/Bom")).default);
    fakeModel("part", (await import("../../../../server/models/Part")).default);
    fakeModel("workOrder", (await import("../../../../server/models/WorkOrder")).default);
    for (const path of ["../../../../server/models/AuditEntry", "../../../../server/models/Event"]) ((await import(path)).default as any).create = async () => ({});
    const { drive } = await import("../../../../server/services/drive/driveClient");
    Object.assign(drive, {
        isInTeamFolders: async () => true,
        deleteFile: async (id: string) => { trashed.push(id); },
    });
    ({ planConfigTwins, fillsFor } = await import("../../../../server/controllers/admin/mergeConfigTwins"));
    const mongoose = await serverMongoose();
    const app = (await import("../../../../server/app")).default;
    Object.defineProperty(mongoose.connection, "readyState", { get: () => 1, configurable: true });
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    api = `http://127.0.0.1:${(server.address() as any).port}/api`;
});
afterAll(() => server?.close());
beforeEach(() => {
    seed();
    writes = [];
    trashed = [];
    afterLoad = null;
});

const run = (body: unknown, headers: Rec = { Authorization: `Bearer ${adminToken}` }) => fetch(`${api}/admin/boms/merge-config-twins`, {
    method: "POST",
    headers: { "x-client-secret": "test-client-secret", "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
});
const find = (name: keyof typeof db, id: string) => db[name].find((d) => d.id === id);

describe("the plan", () => {
    it("sorts each old record: merge, still linked, ambiguous, conflict", () => {
        const plan = planConfigTwins(structuredClone({ boms: db.bom, parts: db.part, workOrders: db.workOrder }));
        expect(plan.merge.map((m) => [m.collection, m.oldId, m.newId])).toEqual([["bom", OLD, OLD + TAG], ["part", KIT, KIT + TAG]]);
        expect(plan.stillLinked).toEqual([{ collection: "bom", oldId: LINKED, twins: [LINKED + TAG], linkedBy: [{ id: ROOT, name: "Robot" }] }]);
        expect(plan.ambiguous).toEqual([{ collection: "bom", oldId: TWO, twins: [TWO + TAG, TWO + TAG2] }]);
        expect(plan.conflicts).toEqual([{ collection: "part", oldId: BOTH, newId: BOTH + TAG, reason: "work order Spacers lists both" }]);
        const [gearbox, kit] = plan.merge;
        // Empty on T only; engineer "Dana" stays; the image moves as a set (so it isn't trashed).
        expect(gearbox.fills).toEqual({ description: "Old notes", comments: "keep me", avatarID: "imgOldGearbox01", driveFileId: "imgOldGearbox01" });
        expect(gearbox.filesToTrash).toEqual([]);
        expect(gearbox.workOrders).toEqual([
            { id: "9901-wo-1", name: "Gearbox x2", deleted: false, fields: ["bomID"] },
            { id: "9901-wo-3", name: "Old order", deleted: true, fields: ["bomID"] },
        ]);
        // T has its own image; STL comes from Onshape in T's configuration: both of O's files go.
        expect(kit.fills).toEqual({ catalogNumber: "9901-4000", price: 120 });
        expect(kit.filesToTrash).toEqual(["imgOldKit000001", "stlOldKit000001"]);
        expect(kit.workOrders).toEqual([{ id: "9901-wo-2", name: "Kits", deleted: false, fields: ["parts", "cncGroups"] }]);
    });
    it("a record without a twin, or a tagged one, is never touched", () => {
        const plan = planConfigTwins({ boms: [{ id: oldId(7) }, { id: oldId(8) + TAG }, { id: "9901-not-onshape" }, { id: `9901-not-onshape${TAG}` }], parts: [], workOrders: [] });
        expect(plan).toEqual({ merge: [], stillLinked: [], ambiguous: [], conflicts: [] });
    });
    it("a made part's catalog number is its identity: never filled", () => {
        expect(fillsFor("part", { catalogNumber: "9901-2000", material: "Steel" }, {})).toEqual({ material: "Steel" });
        expect(fillsFor("part", { catalogNumber: "9901-2000" }, { partType: "purchased" })).toEqual({ catalogNumber: "9901-2000" });
    });
    it("a file another record uses stays", () => {
        const boms = [{ id: OLD, driveFileId: "sharedFile00001" }, { id: OLD + TAG, avatarID: "imgOfTwin000001" }, { id: ROOT, driveFileId: "sharedFile00001" }];
        expect(planConfigTwins({ boms, parts: [], workOrders: [] }).merge[0].filesToTrash).toEqual([]);
    });
});

describe("POST /admin/boms/merge-config-twins", () => {
    it("is a dry run by default: the plan, nothing written", async () => {
        const r = await run({});
        expect(r.status).toBe(200);
        const body = await r.json();
        expect(body.dryRun).toBe(true);
        expect(body.merge).toHaveLength(2);
        expect(body.stillLinked).toHaveLength(1);
        expect(body.merged).toBeUndefined();
        expect((await run({ apply: false })).status).toBe(200);
        expect(writes).toEqual([]);
        expect(trashed).toEqual([]);
    });
    it("{ apply: true } merges: fills T, relinks work orders, deletes O, trashes O's unused files", async () => {
        const r = await run({ apply: true });
        expect(r.status).toBe(200);
        const body = await r.json();
        expect(body.dryRun).toBe(false);
        expect(body.refused).toEqual([]);
        expect(body.merged).toEqual([
            { collection: "bom", oldId: OLD, newId: OLD + TAG, filled: ["description", "comments", "avatarID", "driveFileId"], workOrders: ["9901-wo-1", "9901-wo-3"], filesTrashed: [] },
            { collection: "part", oldId: KIT, newId: KIT + TAG, filled: ["catalogNumber", "price"], workOrders: ["9901-wo-2"], filesTrashed: ["imgOldKit000001", "stlOldKit000001"] },
        ]);
        expect(find("bom", OLD)).toBeUndefined();
        expect(find("part", KIT)).toBeUndefined();
        expect(find("bom", OLD + TAG)).toMatchObject({ description: "Old notes", engineer: "Dana", comments: "keep me", driveFileId: "imgOldGearbox01" });
        expect(find("part", KIT + TAG)).toMatchObject({ avatarID: "imgNewKit000001", price: 120 });
        expect(find("workOrder", "9901-wo-1")!.bomID).toBe(OLD + TAG);
        expect(find("workOrder", "9901-wo-3")!.bomID).toBe(OLD + TAG);
        expect(find("workOrder", "9901-wo-2")).toMatchObject({
            parts: [{ partID: KIT + TAG, Priority: "High" }, { partID: "other" }],
            cncGroups: [{ partIDs: [KIT + TAG, "other"] }],
        });
        expect(trashed).toEqual(["imgOldKit000001", "stlOldKit000001"]);
        // Left alone: still linked, ambiguous, conflict.
        for (const id of [LINKED, TWO]) expect(find("bom", id)).toBeDefined();
        expect(find("part", BOTH)).toBeDefined();
    });
    it("running it again changes nothing", async () => {
        await run({ apply: true });
        writes = [];
        trashed = [];
        const body = await (await run({ apply: true })).json();
        expect(body.merge).toEqual([]);
        expect(body.merged).toEqual([]);
        expect(writes).toEqual([]);
    });
    it("ids: only those old records", async () => {
        const body = await (await run({ apply: true, ids: [KIT] })).json();
        expect(body.merge.map((m: Rec) => m.oldId)).toEqual([KIT]);
        expect(find("bom", OLD)).toBeDefined();
        expect(find("part", KIT)).toBeUndefined();
    });
    it("re-checks each record before writing: a BOM that lists O again refuses it", async () => {
        afterLoad = () => db.bom[0].subAssemblies.push({ bomID: OLD });
        const body = await (await run({ apply: true })).json();
        expect(body.refused).toEqual([{ collection: "bom", oldId: OLD, reason: `is listed by assembly Robot (${ROOT})` }]);
        expect(find("bom", OLD)).toBeDefined();
        expect(find("bom", OLD + TAG)!.description).toBe("");
        expect(body.merged.map((m: Rec) => m.oldId)).toEqual([KIT]);
    });
    it("bad input: 400", async () => {
        for (const body of [{ apply: "yes" }, { apply: 1 }, { ids: [] }, { ids: "x" }, { ids: [5] }, { ids: Array(201).fill("x") }]) {
            expect((await run(body)).status).toBe(400);
        }
        expect(writes).toEqual([]);
    });
    it("admin only: a member gets 403; the admin secret works too", async () => {
        expect((await run({ apply: true }, { Authorization: `Bearer ${memberToken}` })).status).toBe(403);
        expect(writes).toEqual([]);
        expect((await run({}, { "x-admin-secret": "a".repeat(32) })).status).toBe(200);
    });
});
