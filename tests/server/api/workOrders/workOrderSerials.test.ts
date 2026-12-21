/**
 * #50 / security review D2: work-order serial numbers.
 * - A new work order gets the next number from 1000 up (atomic counter); a
 *   client's serialNumber is ignored, and a saved order's number never changes.
 * - Until the admin numbers the existing work orders (POST
 *   /api/admin/workorders/serials, a dry run unless { apply: true }), new ones
 *   are refused with 503 SERIALS_NOT_READY. The run numbers by createdAt then
 *   _id, is safe to repeat, and moves the counter past the highest number.
 * - GET /db/workOrder/serial/:serial: 1-9 digits (else 400), 404 when unknown.
 * - Lists (GET /all, /summary) carry the number.
 */
import { mkdtempSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { serverMongoose } from "../../helpers/testApp";
import { fakeCounter } from "../../helpers/fakeCounter";

vi.setConfig({ hookTimeout: 120_000, testTimeout: 60_000 });

type Rec = Record<string, any>;
let server: Server;
let api = "";
let memberToken = "";
let adminToken = "";
let orders: Rec[] = [];
let counter: Map<string, Rec>;
/** Throw a serial clash on the next insert(s), as a counter behind the stored numbers would. */
let clashes = 0;
const events: Rec[] = [];
const audits: Rec[] = [];

const clone = <T>(v: T): T => structuredClone(v);
const matches = (doc: Rec, filter: Rec) => Object.entries(filter).every(([k, v]) =>
    v && typeof v === "object" && "$exists" in v ? (doc[k] !== undefined) === v.$exists : doc[k] === v);
const query = (result: () => any): any => ({
    lean: async () => result(), sort: (by: Rec) => query(() => sortBy(result(), by)), limit: () => query(result),
    then: (ok: any, bad: any) => Promise.resolve(result()).then(ok, bad),
});
function sortBy(value: any, by: Rec) {
    if (!Array.isArray(value)) return value;
    const keys = Object.entries(by);
    return [...value].sort((a, b) => {
        for (const [k, dir] of keys) {
            const x = a[k] instanceof Date ? a[k].getTime() : a[k], y = b[k] instanceof Date ? b[k].getTime() : b[k];
            if (x === y) continue;
            if (x === undefined) return -1 * (dir as number);
            if (y === undefined) return 1 * (dir as number);
            return (x < y ? -1 : 1) * (dir as number);
        }
        return 0;
    });
}

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.ADMIN_EMAIL = "admin@example.com";
    process.env.ADMIN_SECRET = "a".repeat(32);
    const emails = join(mkdtempSync(join(tmpdir(), "emails-")), "allowed.csv");
    writeFileSync(emails, ["email,name", "member@example.com,Member", ""].join("\n"));
    process.env.ALLOWED_EMAILS_FILE = emails;
    const session = await import("../../../../server/services/auth/session");
    memberToken = session.createSession({ email: "member@example.com", name: "Member", role: "member", client: "website" }).token;
    adminToken = session.createSession({ email: "admin@example.com", name: "Admin", role: "admin", client: "website" }).token;
    const WorkOrder = (await import("../../../../server/models/WorkOrder")).default as any;
    WorkOrder.find = (filter: Rec = {}) => query(() => clone(orders.filter((o) => matches(o, filter))));
    WorkOrder.findOne = (filter: Rec = {}) => query(() => {
        const found = orders.filter((o) => matches(o, filter));
        return found.length ? clone(found) : null;
    });
    // findOne(...).sort({ serialNumber: -1 }): the first of the sorted matches.
    const findOne = WorkOrder.findOne;
    WorkOrder.findOne = (filter: Rec = {}) => {
        const q = findOne(filter);
        const first = (v: any) => (Array.isArray(v) ? v[0] ?? null : v);
        return { ...q, lean: async () => first(await q.lean()), sort: (by: Rec) => query(() => first(sortBy(orders.filter((o) => matches(o, filter)).map(clone), by))), then: (ok: any, bad: any) => q.lean().then(first).then(ok, bad) };
    };
    WorkOrder.exists = async (filter: Rec) => orders.some((o) => matches(o, filter));
    WorkOrder.countDocuments = async (filter: Rec) => orders.filter((o) => matches(o, filter)).length;
    WorkOrder.bulkWrite = async (ops: Rec[]) => {
        let modifiedCount = 0;
        for (const { updateOne } of ops) {
            const doc = orders.find((o) => o._id === updateOne.filter._id && matches(o, { serialNumber: updateOne.filter.serialNumber }));
            if (!doc) continue;
            Object.assign(doc, updateOne.update.$set);
            modifiedCount++;
        }
        return { modifiedCount };
    };
    WorkOrder.findOneAndUpdate = (filter: Rec, update: Rec, options: Rec = {}) => query(() => {
        let doc = orders.find((o) => o.id === filter.id);
        const created = !doc && !!options.upsert;
        if (created) {
            const serial = update.$setOnInsert?.serialNumber;
            if (clashes > 0 || orders.some((o) => o.serialNumber === serial)) {
                clashes = Math.max(0, clashes - 1);
                throw Object.assign(new Error("E11000 duplicate key"), { code: 11000, keyPattern: { serialNumber: 1 } });
            }
            doc = { _id: `oid-${orders.length}`, id: filter.id, parts: [], cncGroups: [], createdAt: new Date(), ...clone(update.$setOnInsert ?? {}) };
            orders.push(doc!);
        }
        Object.assign(doc!, update.$set ?? {});
        return { value: clone(doc), lastErrorObject: { updatedExisting: !created } };
    });
    counter = fakeCounter((await import("../../../../server/models/Counter")).default);
    ((await import("../../../../server/models/AuditEntry")).default as any).create = async (a: Record<string, any>) => { audits.push(a); return a; };
    ((await import("../../../../server/models/Event")).default as any).create = async (e: Record<string, any>) => { events.push(e); return e; };
    ((await import("../../../../server/models/UnsignedWrite")).default as any).bulkWrite = async () => ({});
    const Bom = (await import("../../../../server/models/Bom")).default as any;
    Bom.find = () => query(() => []);
    Bom.findOne = () => query(() => null);
    const Part = (await import("../../../../server/models/Part")).default as any;
    Part.find = () => query(() => []);
    const mongoose = await serverMongoose();
    const app = (await import("../../../../server/app")).default;
    Object.defineProperty(mongoose.connection, "readyState", { get: () => 1, configurable: true });
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    api = `http://127.0.0.1:${(server.address() as any).port}/api`;
});
afterAll(() => server?.close());
beforeEach(() => {
    counter.clear();
    clashes = 0;
    // Three older work orders, saved out of order; one without a date, one deleted.
    orders = [
        { _id: "oid-b", id: "wo-b", name: "Second", createdAt: new Date("2026-02-01") },
        { _id: "oid-a", id: "wo-a", name: "First", createdAt: new Date("2026-01-01") },
        { _id: "oid-c", id: "wo-c", name: "Third (deleted)", createdAt: new Date("2026-03-01"), deletion: { state: "deleted" } },
        { _id: "oid-0", id: "wo-0", name: "No date" },
    ];
});

const call = (method: string, path: string, body?: Rec, token = memberToken) => fetch(`${api}${path}`, {
    method,
    headers: { "x-client-secret": "test-client-secret", "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    ...(body ? { body: JSON.stringify(body) } : {}),
});
const create = (id: string, body: Rec = {}) => call("POST", `/db/workOrder/id/${id}`, { name: id, ...body });
const runSerials = (body: Rec = {}, token = adminToken) => call("POST", "/admin/workorders/serials", body, token);
const serialOf = (id: string) => orders.find((o) => o.id === id)?.serialNumber;

describe("numbering the existing work orders", () => {
    it("pauses new work orders until it has run", async () => {
        const r = await create("wo-new");
        expect(r.status).toBe(503);
        expect(await r.json()).toMatchObject({ code: "SERIALS_NOT_READY" });
        expect(orders.some((o) => o.id === "wo-new")).toBe(false);
    });
    it("a dry run (the default) only reports, oldest first", async () => {
        const r = await runSerials();
        expect(r.status).toBe(200);
        const plan = await r.json();
        expect(plan).toMatchObject({ dryRun: true, alreadyNumbered: 0, toNumber: 4, first: 1000, last: 1003 });
        expect(plan.orders.map((o: Rec) => [o.id, o.serialNumber])).toEqual([["wo-0", 1000], ["wo-a", 1001], ["wo-b", 1002], ["wo-c", 1003]]);
        expect(orders.every((o) => o.serialNumber === undefined)).toBe(true);
        expect((await create("wo-new")).status).toBe(503);
    });
    it("{ apply: true } numbers them by creation date, then new ones continue", async () => {
        const r = await runSerials({ apply: true });
        expect(await r.json()).toMatchObject({ dryRun: false, toNumber: 4, updated: 4 });
        expect(["wo-0", "wo-a", "wo-b", "wo-c"].map(serialOf)).toEqual([1000, 1001, 1002, 1003]);
        expect(counter.get("workOrderSerial")).toMatchObject({ seq: 1003, state: "ready" });
        const made = await create("wo-new");
        expect(made.status).toBe(201);
        expect((await made.json()).serialNumber).toBe(1004);
    });
    it("is safe to run again: numbered ones keep theirs", async () => {
        await runSerials({ apply: true });
        expect((await create("wo-new")).status).toBe(201);
        orders.push({ _id: "oid-late", id: "wo-late", name: "Restored from a backup", createdAt: new Date("2025-01-01") });
        const again = await (await runSerials({ apply: true })).json();
        expect(again).toMatchObject({ alreadyNumbered: 5, toNumber: 1, first: 1005, updated: 1 });
        expect(serialOf("wo-a")).toBe(1001);
        expect(serialOf("wo-late")).toBe(1005);
        expect(await (await runSerials({ apply: true })).json()).toMatchObject({ toNumber: 0, updated: 0 });
    });
    it("pauses creates while it runs (state migrating)", async () => {
        counter.set("workOrderSerial", { _id: "workOrderSerial", seq: 999, state: "migrating" });
        orders = [];
        expect((await create("wo-new")).status).toBe(503);
    });
    it("admin only; apply must be a boolean", async () => {
        expect((await runSerials({ apply: true }, memberToken)).status).toBe(403);
        expect(orders.every((o) => o.serialNumber === undefined)).toBe(true);
        expect((await runSerials({ apply: "yes" })).status).toBe(400);
    });
});

describe("new work orders", () => {
    it("a database with nothing to number is ready by itself, from 1000", async () => {
        orders = [];
        const r = await create("wo-1");
        expect(r.status).toBe(201);
        expect((await r.json()).serialNumber).toBe(1000);
        expect((await (await create("wo-2")).json()).serialNumber).toBe(1001);
    });
    it("events and the audit log name it by its serial number", async () => {
        orders = [];
        events.length = 0;
        audits.length = 0;
        await create("wo-1", { name: "" });
        await vi.waitFor(() => expect(events.find((e) => e.kind === "workOrder.create")).toMatchObject({ record: { id: "wo-1", name: "1000" }, message: expect.stringMatching(/created work order 1000$/) }));
        await vi.waitFor(() => expect(audits.find((a) => a.collection === "workOrder")).toMatchObject({ recordName: "1000" }));
    });
    it("ignore a client's serialNumber, and a save never changes the number", async () => {
        orders = [];
        expect((await (await create("wo-1", { serialNumber: 5 })).json()).serialNumber).toBe(1000);
        const saved = await create("wo-1", { serialNumber: 7, name: "Renamed" });
        expect(saved.status).toBe(200);
        expect(await saved.json()).toMatchObject({ serialNumber: 1000, name: "Renamed" });
    });
    it("a clash with a stored number (counter behind) takes the next free one", async () => {
        orders = [{ _id: "x", id: "wo-x", serialNumber: 1000, createdAt: new Date() }];
        counter.set("workOrderSerial", { _id: "workOrderSerial", seq: 999, state: "ready" });
        const r = await create("wo-new");
        expect(r.status).toBe(201);
        expect((await r.json()).serialNumber).toBe(1001);
    });
});

describe("GET /db/workOrder/serial/:serial", () => {
    it("finds by number; 404 when none has it; 400 unless 1-9 digits", async () => {
        await runSerials({ apply: true });
        const r = await call("GET", "/db/workOrder/serial/1001");
        expect(r.status).toBe(200);
        expect(await r.json()).toMatchObject({ id: "wo-a", serialNumber: 1001 });
        expect((await call("GET", "/db/workOrder/serial/999999")).status).toBe(404);
        for (const bad of ["abc", "10a", "-1", "1.5", "1234567890", "%20" + "1"]) {
            const res = await call("GET", `/db/workOrder/serial/${bad}`);
            expect(res.status).toBe(400);
        }
    });
    it("the same access as GET /id/:id: no session, no read", async () => {
        const withoutClient = await fetch(`${api}/db/workOrder/serial/1000`);
        const byId = await fetch(`${api}/db/workOrder/id/wo-a`);
        expect(withoutClient.status).toBe(byId.status);
    });
});

describe("lists carry the number", () => {
    it("GET /summary", async () => {
        await runSerials({ apply: true });
        const r = await call("GET", "/db/workOrder/summary");
        expect(r.status).toBe(200);
        const body = await r.json();
        const items: Rec[] = Array.isArray(body) ? body : body.items ?? body.workOrders ?? [];
        expect(items.find((i) => i.id === "wo-a")?.serialNumber).toBe(1001);
    });
});
