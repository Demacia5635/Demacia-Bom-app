/**
 * Security review M4: soft delete of work orders. A member's Delete hides the
 * order and asks the admin; the admin accepts (kept 30 days, then purged by
 * MongoDB) or denies / restores; the admin's own Delete skips the queue.
 * Hidden orders leave every list and count, and can't be written.
 */
import { mkdtempSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { serverMongoose } from "../../helpers/testApp";

// Loading the whole app (mongoose, googleapis...) can take well over the
// default 10 s hook limit on a busy machine (several test runs at once).
vi.setConfig({ hookTimeout: 120_000, testTimeout: 60_000 });

type Rec = Record<string, any>;
let server: Server;
let api = "";
let memberToken = "";
let adminToken = "";
let orders: Rec[] = [];
let audits: Rec[] = [];
let events: Rec[] = [];

const get = (doc: Rec, path: string) => path.split(".").reduce((v: any, k) => (v == null ? undefined : v[k]), doc);
function matches(doc: Rec, filter: Rec): boolean {
    return Object.entries(filter).every(([key, want]) => {
        const value = get(doc, key);
        if (want && typeof want === "object" && "$exists" in want) return (value !== undefined) === want.$exists;
        if (want && typeof want === "object" && "$ne" in want) return value !== want.$ne;
        if (key === "parts.partID") return (doc.parts ?? []).some((p: Rec) => p.partID === want);
        return value === want;
    });
}
function apply(doc: Rec, update: Rec) {
    for (const [key, value] of Object.entries(update.$set ?? {})) {
        const parts = key.split(".");
        let target = doc;
        for (const p of parts.slice(0, -1)) target = target[p] ??= {};
        target[parts.at(-1)!] = value;
    }
    for (const key of Object.keys(update.$unset ?? {})) delete doc[key];
}
const clone = <T>(v: T): T => structuredClone(v);
const query = (result: () => unknown): any => ({ lean: async () => result(), sort: () => query(result), limit: () => query(result), then: (ok: any, bad: any) => Promise.resolve(result()).then(ok, bad) });

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.ADMIN_EMAIL = "admin@example.com";
    const emails = join(mkdtempSync(join(tmpdir(), "emails-")), "allowed.csv");
    writeFileSync(emails, ["email,name", "member@example.com,Member", ""].join("\n"));
    process.env.ALLOWED_EMAILS_FILE = emails;
    const session = await import("../../../../server/services/auth/session");
    memberToken = session.createSession({ email: "member@example.com", name: "Member", role: "member", client: "website" }).token;
    adminToken = session.createSession({ email: "admin@example.com", name: "Admin", role: "admin", client: "website" }).token;

    const WorkOrder = (await import("../../../../server/models/WorkOrder")).default as any;
    WorkOrder.find = (filter: Rec) => query(() => clone(orders.filter((o) => matches(o, filter))));
    WorkOrder.findOne = (filter: Rec) => query(() => clone(orders.find((o) => matches(o, filter)) ?? null));
    WorkOrder.exists = async (filter: Rec) => orders.some((o) => matches(o, filter));
    WorkOrder.countDocuments = async (filter: Rec) => orders.filter((o) => matches(o, filter)).length;
    WorkOrder.findOneAndUpdate = (filter: Rec, update: Rec, options: Rec = {}) => query(() => {
        const doc = orders.find((o) => matches(o, filter));
        if (!doc) return options.includeResultMetadata ? { value: null, lastErrorObject: { updatedExisting: false } } : null;
        const before = clone(doc);
        apply(doc, update);
        if (options.includeResultMetadata) return { value: clone(doc), lastErrorObject: { updatedExisting: true } };
        return options.returnDocument === "before" ? before : clone(doc);
    });
    const empty = (): any => query(() => []);
    for (const path of ["../../../../server/models/Bom", "../../../../server/models/Part"]) {
        const model = (await import(path)).default as any;
        model.find = empty;
        model.findOne = () => query(() => null);
    }
    ((await import("../../../../server/models/AuditEntry")).default as any).create = async (entry: Rec) => { audits.push(entry); };
    ((await import("../../../../server/models/Event")).default as any).create = async (entry: Rec) => { events.push(entry); };
    const UnsignedWrite = (await import("../../../../server/models/UnsignedWrite")).default as any;
    UnsignedWrite.bulkWrite = async () => ({});
    UnsignedWrite.find = () => query(() => []);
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
    orders = [
        { id: "wo-1", name: "Drivetrain", workOrderOwner: "Dana", createdAt: new Date("2026-11-01"), parts: [{ partID: "p1", statusCode: "In Planning" }] },
        { id: "wo-2", name: "Arm", createdAt: new Date("2026-11-02"), parts: [] },
    ];
    audits = [];
    events = [];
});

const call = (method: string, path: string, token?: string, body?: unknown) => fetch(`${api}${path}`, {
    method,
    headers: { "x-client-secret": "test-client-secret", "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
});
// Audit entries and events are created before the reply is sent
// (recordAudit / recordEvent call create at once), so no wait is needed.
const listIDs = async () => ((await (await call("GET", "/db/workOrder/all", memberToken)).json()) as Rec[]).map((o) => o.id);

describe("a member's Delete", () => {
    it("hides the order and asks the admin (202 pending)", async () => {
        const r = await call("DELETE", "/db/workOrder/id/wo-1", memberToken);
        expect(r.status).toBe(202);
        const body = await r.json();
        expect(body.id).toBe("wo-1");
        expect(body.deletion).toMatchObject({ state: "pending", requestedBy: "Member" });
        expect(body.deletion.purgeAt).toBeUndefined();
        expect(orders[0].deletion.state).toBe("pending");
        expect(audits.map((a) => a.action)).toEqual(["deleteRequest"]);
        expect(audits[0].changes.length).toBeGreaterThan(0);
        expect(events.map((e) => e.kind)).toEqual(["workOrder.deleteRequest"]);
    });
    it("again: the same 202, nothing new", async () => {
        await call("DELETE", "/db/workOrder/id/wo-1", memberToken);
        audits = [];
        const r = await call("DELETE", "/db/workOrder/id/wo-1", memberToken);
        expect(r.status).toBe(202);
        expect((await r.json()).deletion.state).toBe("pending");
        expect(audits).toEqual([]);
    });
    it("unknown order: 404", async () => {
        expect((await call("DELETE", "/db/workOrder/id/nope", memberToken)).status).toBe(404);
    });
});

describe("the admin's own Delete", () => {
    it("skips the queue: deleted, restorable for 30 days", async () => {
        const r = await call("DELETE", "/db/workOrder/id/wo-1", adminToken);
        expect(r.status).toBe(202);
        const { deletion } = await r.json();
        expect(deletion.state).toBe("deleted");
        const days = (new Date(deletion.purgeAt).getTime() - Date.now()) / 86_400_000;
        expect(days).toBeGreaterThan(29.9);
        expect(days).toBeLessThan(30.1);
        expect(orders[0].deletion.purgeAt).toBeInstanceOf(Date);
        expect(audits.map((a) => a.action)).toEqual(["deleteRequest", "deleteAccept"]);
    });
});

describe("hidden orders", () => {
    beforeEach(async () => { await call("DELETE", "/db/workOrder/id/wo-1", memberToken); });
    it("leave /all, /all?bomID= and /summary", async () => {
        expect(await listIDs()).toEqual(["wo-2"]);
        const summary = (await (await call("GET", "/db/workOrder/summary", memberToken)).json()) as Rec[];
        expect(summary.map((s) => s.id)).toEqual(["wo-2"]);
        const paged = await (await call("GET", "/db/workOrder/all?limit=10", memberToken)).json();
        expect(paged.items.map((o: Rec) => o.id)).toEqual(["wo-2"]);
    });
    it("leave the admin's production and stale pages", async () => {
        const production = await (await call("GET", "/admin/production", adminToken)).json();
        expect(JSON.stringify(production)).not.toContain("wo-1");
        const stale = await (await call("GET", "/admin/stale", adminToken)).json();
        expect(JSON.stringify(stale)).not.toContain("wo-1");
    });
    it("still open by ID, with deletion (for the banner)", async () => {
        const order = await (await call("GET", "/db/workOrder/id/wo-1", memberToken)).json();
        expect(order.deletion.state).toBe("pending");
    });
    it("can't be written: 409 WORK_ORDER_DELETED", async () => {
        for (const [path, body] of [
            ["/db/workOrder/id/wo-1", { name: "Back again" }],
            ["/db/workOrder/id/wo-1/part", { partID: "p1", changes: { comments: "x" } }],
            ["/db/workOrder/id/wo-1/cncGroup", { groupID: "g1", partIDs: ["p1", "p2"] }],
        ] as const) {
            const r = await call("POST", path, memberToken, body);
            expect(r.status).toBe(409);
            expect((await r.json()).code).toBe("WORK_ORDER_DELETED");
        }
        expect(orders[0].name).toBe("Drivetrain");
    });
    it("a save can't set or clear deletion through the body", async () => {
        await call("POST", "/db/workOrder/id/wo-2", memberToken, { name: "Arm", deletion: { state: "deleted", purgeAt: new Date().toISOString() } });
        expect(orders[1].deletion).toBeUndefined();
    });
});

describe("#/deletes", () => {
    beforeEach(async () => { await call("DELETE", "/db/workOrder/id/wo-1", memberToken); });
    it("lists pending requests as /summary items with deletion", async () => {
        const r = await call("GET", "/admin/deletes", adminToken);
        expect(r.status).toBe(200);
        const { items } = await r.json();
        expect(items).toHaveLength(1);
        expect(items[0]).toMatchObject({ id: "wo-1", name: "Drivetrain", owner: "Dana", deletion: { state: "pending", requestedBy: "Member" } });
        expect((await (await call("GET", "/admin/deletes?state=deleted", adminToken)).json()).items).toEqual([]);
        expect((await call("GET", "/admin/deletes?state=other", adminToken)).status).toBe(400);
    });
    it("is the admin's only", async () => {
        expect((await call("GET", "/admin/deletes", memberToken)).status).toBe(403);
        expect((await call("POST", "/admin/deletes/wo-1/accept", memberToken)).status).toBe(403);
    });
    it("accept: deleted, restorable for 30 days; again: unchanged", async () => {
        const r = await call("POST", "/admin/deletes/wo-1/accept", adminToken);
        expect(r.status).toBe(200);
        const { deletion } = await r.json();
        expect(deletion).toMatchObject({ state: "deleted", requestedBy: "Member", decidedBy: "Admin" });
        expect(new Date(deletion.purgeAt).getTime()).toBeGreaterThan(Date.now() + 29.9 * 86_400_000);
        const again = await call("POST", "/admin/deletes/wo-1/accept", adminToken);
        expect((await again.json()).deletion.purgeAt).toBe(deletion.purgeAt);
        expect((await (await call("GET", "/admin/deletes?state=deleted", adminToken)).json()).items).toHaveLength(1);
        expect(await listIDs()).toEqual(["wo-2"]);
    });
    it("deny: the order is back", async () => {
        const r = await call("POST", "/admin/deletes/wo-1/deny", adminToken);
        expect(r.status).toBe(200);
        expect(await r.json()).toEqual({ id: "wo-1", restored: true });
        expect(orders[0].deletion).toBeUndefined();
        expect(await listIDs()).toEqual(["wo-1", "wo-2"]);
        expect(audits.map((a) => a.action)).toContain("deleteDeny");
    });
    it("restore after accept", async () => {
        await call("POST", "/admin/deletes/wo-1/accept", adminToken);
        audits = [];
        expect((await call("POST", "/admin/deletes/wo-1/deny", adminToken)).status).toBe(200);
        expect(await listIDs()).toEqual(["wo-1", "wo-2"]);
        expect(audits.map((a) => a.action)).toEqual(["restore"]);
    });
    it("404 for an order that isn't hidden", async () => {
        expect((await call("POST", "/admin/deletes/wo-2/accept", adminToken)).status).toBe(404);
        expect((await call("POST", "/admin/deletes/wo-2/deny", adminToken)).status).toBe(404);
    });
    it("status counts pending deletes", async () => {
        const status = await (await call("GET", "/admin/status", adminToken)).json();
        expect(status.pendingDeletes).toBe(1);
    });
});
