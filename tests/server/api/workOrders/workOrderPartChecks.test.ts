/**
 * Security review L14: the server checks work-order line edits itself.
 * - POST /db/workOrder/id/:id/part: status, priority and method only from the
 *   website's lists (shared/util/workOrders/workOrderOptions.ts), text fields
 *   up to 4000 characters; a value equal to the stored one always passes.
 * - POST /db/workOrder/id/:id/cncGroup: only parts the work order lists or
 *   its BOM has, and parts joining a group must pass the CNC rule (cncMergeCheck).
 * Security review L15: creating a work order (POST /db/workOrder/id/:id)
 * checks its lines the same way, only its BOM's parts, and caps its own text.
 */
import { mkdtempSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { serverMongoose } from "../../helpers/testApp";
import { fakeCounter } from "../../helpers/fakeCounter";

// Loading the whole app can take well over the default 10 s hook limit on a busy machine.
vi.setConfig({ hookTimeout: 120_000, testTimeout: 60_000 });

type Rec = Record<string, any>;
let server: Server;
let api = "";
let memberToken = "";
let orders: Rec[] = [];
let boms: Rec[] = [];
let parts: Rec[] = [];
let groupWrites = 0;

const clone = <T>(v: T): T => structuredClone(v);
const query = (result: () => unknown): any => ({ lean: async () => result(), sort: () => query(result), limit: () => query(result), then: (ok: any, bad: any) => Promise.resolve(result()).then(ok, bad) });
const inList = (value: unknown, want: unknown) => (want && typeof want === "object" && "$in" in want ? (want as { $in: unknown[] }).$in.includes(value) : value === want);

/** The work order matching { id, "parts.partID": x | { $ne: x } }. */
function findOrder(filter: Rec) {
    return orders.find((o) => {
        if (o.id !== filter.id) return false;
        const want = filter["parts.partID"];
        if (want === undefined) return true;
        const has = (o.parts ?? []).some((p: Rec) => p.partID === (typeof want === "object" ? want.$ne : want));
        return typeof want === "object" ? !has : has;
    });
}

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    const emails = join(mkdtempSync(join(tmpdir(), "emails-")), "allowed.csv");
    writeFileSync(emails, ["email,name", "member@example.com,Member", ""].join("\n"));
    process.env.ALLOWED_EMAILS_FILE = emails;
    const session = await import("../../../../server/services/auth/session");
    memberToken = session.createSession({ email: "member@example.com", name: "Member", role: "member", client: "website" }).token;
    const WorkOrder = (await import("../../../../server/models/WorkOrder")).default as any;
    WorkOrder.findOne = (filter: Rec, projection: Rec = {}) => query(() => {
        const doc = findOrder(filter);
        if (!doc) return null;
        const copy = clone(doc);
        const elem = projection.parts?.$elemMatch;
        if (elem) copy.parts = copy.parts.filter((p: Rec) => p.partID === elem.partID);
        return copy;
    });
    WorkOrder.exists = async (filter: Rec) => !!findOrder(filter);
    WorkOrder.findOneAndUpdate = (filter: Rec, update: Rec, options: Rec = {}) => query(() => {
        let doc = findOrder(filter);
        const created = !doc && !!options.upsert;
        if (created) {
            const inserted: Rec = { id: filter.id, parts: [], cncGroups: [], ...clone(update.$setOnInsert ?? {}) };
            orders.push(inserted);
            doc = inserted;
        }
        if (!doc) return options.includeResultMetadata ? { value: null, lastErrorObject: { updatedExisting: false } } : null;
        if (update.$push) doc.parts.push(update.$push.parts);
        for (const [key, value] of Object.entries(update.$set ?? {})) {
            if (key.startsWith("parts.$.")) doc.parts.find((p: Rec) => p.partID === filter["parts.partID"])[key.slice(8)] = value;
            else doc[key] = value;
        }
        return options.includeResultMetadata ? { value: clone(doc), lastErrorObject: { updatedExisting: !created } } : clone(doc);
    });
    WorkOrder.collection.findOneAndUpdate = async (filter: Rec) => {
        groupWrites++;
        return clone(orders.find((o) => o.id === filter.id) ?? null);
    };
    // New work orders take a serial number (#50): an in-memory counter.
    fakeCounter((await import("../../../../server/models/Counter")).default);
    const Bom = (await import("../../../../server/models/Bom")).default as any;
    Bom.find = (filter: Rec) => query(() => clone(boms.filter((b) => inList(b.id, filter.id))));
    const Part = (await import("../../../../server/models/Part")).default as any;
    Part.find = (filter: Rec) => query(() => clone(parts.filter((p) => inList(p.id, filter.id))));
    Part.findOne = () => query(() => null);
    ((await import("../../../../server/models/AuditEntry")).default as any).create = async () => undefined;
    ((await import("../../../../server/models/Event")).default as any).create = async () => undefined;
    const UnsignedWrite = (await import("../../../../server/models/UnsignedWrite")).default as any;
    UnsignedWrite.bulkWrite = async () => ({});
    ((await import("../../../../server/services/drive/driveClient")).drive as any).checkConnection = async () => ({ connected: true });
    const mongoose = await serverMongoose();
    const app = (await import("../../../../server/app")).default;
    Object.defineProperty(mongoose.connection, "readyState", { get: () => 1, configurable: true });
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    api = `http://127.0.0.1:${(server.address() as any).port}/api`;
});
afterAll(() => server?.close());
beforeEach(() => {
    orders = [{
        id: "wo-1", name: "Drivetrain", bomID: "bom-1",
        parts: [
            { partID: "p1", statusCode: "In Planning", Priority: "Medium", manufacturingMethod: "Manual" },
            // From before the current lists: a numeric status and an old method.
            { partID: "p2", statusCode: 3, Priority: "Urgent", manufacturingMethod: "Laser cut" },
        ],
        cncGroups: [],
    }];
    boms = [
        { id: "bom-1", parts: [{ partID: "p1" }, { partID: "p2" }, { partID: "p3" }], subAssemblies: [{ bomID: "bom-2" }] },
        { id: "bom-2", parts: [{ partID: "p4" }] },
    ];
    parts = [
        { id: "p1", size: "100 × 50 × 6 mm", material: "Aluminum 6061" },
        { id: "p2", size: "200 × 80 × 6 mm", material: "Aluminum 6061" },
        { id: "p3", size: "300 × 90 × 6 mm", material: "Polycarbonate" },
        { id: "p4", size: "120 × 40 × 6.02 mm", material: "Al 7075" },
    ];
    groupWrites = 0;
});

const post = (path: string, body: unknown) => fetch(`${api}${path}`, {
    method: "POST",
    headers: { "x-client-secret": "test-client-secret", "Content-Type": "application/json", Authorization: `Bearer ${memberToken}` },
    body: JSON.stringify(body),
});
const editPart = (partID: string, changes: Rec) => post("/db/workOrder/id/wo-1/part", { partID, changes });
const setGroup = (body: Rec) => post("/db/workOrder/id/wo-1/cncGroup", body);
const line = (partID: string) => orders[0].parts.find((p: Rec) => p.partID === partID);

describe("POST /id/:id/part", () => {
    it("takes values from the lists, made and bought statuses alike", async () => {
        expect((await editPart("p1", { statusCode: "In manufacturing", Priority: "High", manufacturingMethod: "CNC" })).status).toBe(200);
        expect((await editPart("p1", { statusCode: "To buy" })).status).toBe(200);
        expect(line("p1")).toMatchObject({ statusCode: "To buy", Priority: "High", manufacturingMethod: "CNC" });
    });
    it("rejects a status that isn't in the lists: 400", async () => {
        const r = await editPart("p1", { statusCode: "Done-ish" });
        expect(r.status).toBe(400);
        const body = await r.json();
        expect(body.fields).toEqual(["statusCode"]);
        expect(body.message).toContain("statusCode must be one of");
        expect(line("p1").statusCode).toBe("In Planning");
    });
    it("rejects a priority or method that isn't in the lists", async () => {
        expect((await editPart("p1", { Priority: "Urgent" })).status).toBe(400);
        expect((await editPart("p1", { manufacturingMethod: "Laser cut" })).status).toBe(400);
        expect(line("p1")).toMatchObject({ Priority: "Medium", manufacturingMethod: "Manual" });
    });
    it("rejects a statusCode that isn't text (a number, an object)", async () => {
        for (const statusCode of [2, { $gt: "" }, ["In Planning"], null]) {
            const r = await editPart("p1", { statusCode });
            expect(r.status).toBe(400);
            expect((await r.json()).message).toBe("statusCode must be text");
        }
        expect(line("p1").statusCode).toBe("In Planning");
    });
    it("rejects text over 4000 characters, takes 4000", async () => {
        for (const field of ["comments", "links", "productionMakingOwner"]) {
            const r = await editPart("p1", { [field]: "x".repeat(4001) });
            expect(r.status).toBe(400);
            expect(await r.json()).toMatchObject({ message: `${field} may be up to 4000 characters`, code: "TEXT_TOO_LONG", max: 4000, fields: [field] });
        }
        expect((await editPart("p1", { comments: "x".repeat(4000) })).status).toBe(200);
        // Other refusals keep the generic code.
        expect((await (await editPart("p1", { Priority: "Urgent" })).json()).code).toBe("BAD_REQUEST");
        expect((await editPart("p1", { comments: 5 })).status).toBe(400);
    });
    it("takes a cleared value (\"\")", async () => {
        expect((await editPart("p1", { Priority: "", comments: "" })).status).toBe(200);
        expect(line("p1").Priority).toBe("");
    });
    it("takes an unchanged legacy value sent back with another edit", async () => {
        const r = await editPart("p2", { statusCode: 3, Priority: "Urgent", manufacturingMethod: "Laser cut", comments: "cut on Sunday" });
        expect(r.status).toBe(200);
        expect(line("p2")).toMatchObject({ statusCode: 3, Priority: "Urgent", comments: "cut on Sunday" });
        // Changing it to another value outside the lists is still refused.
        expect((await editPart("p2", { Priority: "Critical" })).status).toBe(400);
    });
    it("checks a line the work order doesn't list yet (added from the BOM)", async () => {
        expect((await editPart("p3", { statusCode: "Nope" })).status).toBe(400);
        expect((await editPart("p3", { statusCode: "In Planning" })).status).toBe(200);
        expect(line("p3").statusCode).toBe("In Planning");
    });
});

describe("POST /id/:id/cncGroup", () => {
    it("merges parts the work order lists or its BOM has (sub-assemblies too)", async () => {
        const r = await setGroup({ partIDs: ["p1", "p2", "p4"] });
        expect(r.status).toBe(200);
        expect(groupWrites).toBe(1);
    });
    it("refuses a part ID that isn't in the work order or its BOM: 400", async () => {
        const r = await setGroup({ partIDs: ["p1", "intruder"] });
        expect(r.status).toBe(400);
        const body = await r.json();
        expect(body.fields).toEqual(["partIDs"]);
        expect(body.message).toBe("Not in this work order or its BOM: intruder");
        expect(body).toMatchObject({ code: "LINES_NOT_IN_BOM", partIDs: ["intruder"] });
        expect(groupWrites).toBe(0);
    });
    it("refuses links over 4000 characters: TEXT_TOO_LONG with the max", async () => {
        const r = await setGroup({ partIDs: ["p1", "p2", "p4"], links: "x".repeat(4001) });
        expect(r.status).toBe(400);
        expect(await r.json()).toMatchObject({ code: "TEXT_TOO_LONG", max: 4000, fields: ["links"] });
        expect(groupWrites).toBe(0);
    });
    it("refuses parts the CNC rule doesn't allow (aluminum with polycarbonate)", async () => {
        const r = await setGroup({ partIDs: ["p1", "p3"] });
        expect(r.status).toBe(400);
        expect((await r.json()).message).toBe("Polycarbonate and aluminum parts can't be cut in one CNC run");
        expect(groupWrites).toBe(0);
    });
    it("refuses parts with no shared side of 10 mm or less", async () => {
        parts[1].size = "200 × 80 × 12 mm";
        expect((await setGroup({ partIDs: ["p1", "p2"] })).status).toBe(400);
    });
    it("lets a group shrink even when its parts no longer pass the rule", async () => {
        orders[0].cncGroups = [{ id: "g1", partIDs: ["p1", "p2", "p4"], links: "" }];
        parts[0].material = "PLA";
        expect((await setGroup({ groupID: "g1", partIDs: ["p1", "p2"] })).status).toBe(200);
        orders[0].cncGroups[0].partIDs = ["p1", "p2"]; // the stub doesn't write groups
        // Adding a part to it is checked again.
        expect((await setGroup({ groupID: "g1", partIDs: ["p1", "p2", "p4"] })).status).toBe(400);
    });
    it("an unknown work order is still 404", async () => {
        expect((await post("/db/workOrder/id/nope/cncGroup", { partIDs: ["p1", "p2"] })).status).toBe(404);
    });
});

describe("POST /id/:id (creating a work order)", () => {
    const now = new Date().toISOString();
    /** A line exactly as WorkOrderForm.tsx collectWorkOrderParts makes it. */
    const formLine = (partID: string, isPurchased: boolean, method?: string) => ({
        partID,
        statusCode: isPurchased ? "Untracked" : 0,
        ...(method ? { manufacturingMethod: method } : {}),
        productionGCOwner: "",
        productionMakingOwner: "",
        updatedAt: now,
        createdAt: now,
    });
    /** The body exactly as WorkOrderForm.tsx handleSubmit sends it. */
    const formBody = (id: string, lines: unknown[], extra: Rec = {}) => ({
        id, name: "Climber", bomID: "bom-1", workOrderOwner: "Dana", description: "For the regional",
        parts: lines, avatarID: "1AvatarDriveFileId_abcdefghij", comments: "", createdAt: now, updatedAt: now, ...extra,
    });
    const create = (id: string, body: unknown) => post(`/db/workOrder/id/${id}`, body);
    const order = (id: string) => orders.find((o) => o.id === id);

    it("takes exactly what the website's form sends: 201", async () => {
        const r = await create("wo-new", formBody("wo-new", [
            formLine("p1", false, "CNC"),
            formLine("p2", false), // neither or both file ticks: no method
            formLine("p3", true, "Purchased"),
            formLine("p4", false, "Printed"),
        ]));
        expect(r.status).toBe(201);
        const lines = order("wo-new")!.parts;
        expect(lines.map((p: Rec) => p.partID)).toEqual(["p1", "p2", "p3", "p4"]);
        expect(lines[0]).toMatchObject({ statusCode: 0, manufacturingMethod: "CNC" });
        expect(lines[2]).toMatchObject({ statusCode: "Untracked", manufacturingMethod: "Purchased" });
    });
    it("stores only partID and the editable fields; dates, updatedBy and the snapshot are the server's (N4)", async () => {
        parts[0].revision = 4;
        const before = Date.now();
        const r = await create("wo-n4", formBody("wo-n4", [{
            ...formLine("p1", false, "CNC"),
            comments: "deburr",
            updatedBy: "Someone else",
            createdAt: "2001-01-01T00:00:00.000Z",
            updatedAt: "2001-01-01T00:00:00.000Z",
            quantityTotal: 999,
            revisionAtCreation: 1,
            quantityAtCreation: 50,
            deletion: { state: "deleted" },
        }]));
        expect(r.status).toBe(201);
        const [line] = order("wo-n4")!.parts;
        expect(Object.keys(line).sort()).toEqual([
            "comments", "createdAt", "manufacturingMethod", "partID", "productionGCOwner", "productionMakingOwner",
            "quantityAtCreation", "revisionAtCreation", "statusCode", "updatedAt", "updatedBy",
        ]);
        expect(line).toMatchObject({ partID: "p1", statusCode: 0, manufacturingMethod: "CNC", comments: "deburr", updatedBy: "Member", revisionAtCreation: 4, quantityAtCreation: 1 });
        for (const date of [line.createdAt, line.updatedAt]) expect(new Date(date).getTime()).toBeGreaterThanOrEqual(before);
    });
    it("drops a method that isn't on the list (old part data) instead of refusing: 201", async () => {
        const r = await create("wo-old", formBody("wo-old", [formLine("p1", false, "Laser cut"), formLine("p2", false, "CNC")]));
        expect(r.status).toBe(201);
        const lines = order("wo-old")!.parts;
        expect(lines[0].manufacturingMethod).toBeUndefined();
        expect(lines[1].manufacturingMethod).toBe("CNC");
    });
    it("refuses a part that isn't in the work order's BOM: 400, nothing created", async () => {
        const r = await create("wo-x", formBody("wo-x", [formLine("p1", false), formLine("intruder", false)]));
        expect(r.status).toBe(400);
        const body = await r.json();
        expect(body.fields).toEqual(["parts"]);
        expect(body.message).toContain("Not in the work order's BOM: intruder");
        expect(body).toMatchObject({ code: "LINES_NOT_IN_BOM", partIDs: ["intruder"] });
        expect(order("wo-x")).toBeUndefined();
    });
    it("refuses a bad line: a status off the list, a non-text status, oversize text, a long or missing partID", async () => {
        for (const line of [
            { ...formLine("p1", false), statusCode: "Done-ish" } as unknown,
            { ...formLine("p1", false), statusCode: { $gt: "" } },
            { ...formLine("p1", false), statusCode: 7 },
            { ...formLine("p1", false), comments: "x".repeat(4001) },
            { ...formLine("p1", false), partID: "p".repeat(201) },
            { statusCode: 0 },
            "p1",
        ]) {
            const r = await create("wo-x", formBody("wo-x", [line]));
            expect(r.status).toBe(400);
            expect((await r.json()).fields).toEqual(["parts"]);
        }
        expect(order("wo-x")).toBeUndefined();
    });
    it("a line's text too long: TEXT_TOO_LONG with the max", async () => {
        const r = await create("wo-x", formBody("wo-x", [{ ...formLine("p1", false), comments: "x".repeat(4001) }]));
        expect(await r.json()).toMatchObject({ message: "Line p1: comments may be up to 4000 characters", code: "TEXT_TOO_LONG", max: 4000, fields: ["parts"] });
    });
    it("needs a bomID when it has lines", async () => {
        const r = await create("wo-x", formBody("wo-x", [formLine("p1", false)], { bomID: undefined }));
        expect(r.status).toBe(400);
        expect((await r.json()).message).toBe("A work order with parts needs its bomID");
    });
    it("caps its own text: name 200, description and comments 4000", async () => {
        for (const [field, length] of [["name", 201], ["workOrderOwner", 201], ["description", 4001], ["comments", 4001]] as const) {
            const r = await create("wo-x", formBody("wo-x", [], { [field]: "x".repeat(length) }));
            expect(r.status).toBe(400);
            const max = field === "name" || field === "workOrderOwner" ? 200 : 4000;
            expect(await r.json()).toMatchObject({ message: `${field} may be up to ${max} characters`, code: "TEXT_TOO_LONG", max, fields: [field] });
        }
        expect((await create("wo-x", formBody("wo-x", [], { name: 5 }))).status).toBe(400);
        expect((await create("wo-x", formBody("wo-x", [], { name: "x".repeat(200), description: "x".repeat(4000) }))).status).toBe(201);
    });
    it("refuses an avatarID that's a URL (security review L9)", async () => {
        const r = await create("wo-x", formBody("wo-x", [], { avatarID: "https://evil.example.com/a.png" }));
        expect(r.status).toBe(400);
        expect((await r.json()).fields).toEqual(["avatarID"]);
        expect(order("wo-x")).toBeUndefined();
    });
    it("a save of an existing work order ignores parts (not checked, not written)", async () => {
        const r = await create("wo-1", { name: "Drivetrain 2", parts: [{ partID: "intruder", statusCode: "Done-ish" }] });
        expect(r.status).toBe(200);
        expect(order("wo-1")!.name).toBe("Drivetrain 2");
        expect(order("wo-1")!.parts.map((p: Rec) => p.partID)).toEqual(["p1", "p2"]);
    });
});
