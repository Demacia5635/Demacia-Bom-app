/**
 * Security review L6 and L8: error replies don't repeat Mongoose's message or
 * Drive's internals to members, and database reads without a session have a
 * per-IP limit (whole lists and BOM trees cost more).
 */
import { mkdtempSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { serverMongoose } from "../../helpers/testApp";

// Loading the whole app (mongoose, googleapis...) can take well over the
// default 10 s hook limit on a busy machine (several test runs at once).
vi.setConfig({ hookTimeout: 120_000, testTimeout: 60_000 });

let server: Server;
let api = "";
let memberToken = "";
let adminToken = "";
let readLimiter: typeof import("../../../../server/services/limits/readLimiter");

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.ADMIN_EMAIL = "admin@example.com";
    const emails = join(mkdtempSync(join(tmpdir(), "emails-")), "allowed.csv");
    writeFileSync(emails, ["email,name", "member@example.com,Member", ""].join("\n"));
    process.env.ALLOWED_EMAILS_FILE = emails;
    readLimiter = await import("../../../../server/services/limits/readLimiter");
    const session = await import("../../../../server/services/auth/session");
    memberToken = session.createSession({ email: "member@example.com", name: "M", role: "member", client: "website" }).token;
    adminToken = session.createSession({ email: "admin@example.com", name: "A", role: "admin", client: "website" }).token;
    const none = (): any => ({ lean: async () => [], sort: () => none(), limit: () => none(), skip: () => none(), select: () => none() });
    const Part = (await import("../../../../server/models/Part")).default as any;
    Part.find = none;
    Part.countDocuments = async () => 0;
    Part.findOne = () => ({
        lean: async () => { throw Object.assign(new Error('Cast to Number failed for value "SECRET_VALUE" (type string) at path "quantity"'), { name: "CastError", path: "quantity" }); },
    });
    const { drive } = await import("../../../../server/services/drive/driveClient");
    (drive as any).checkConnection = async () => ({ connected: false, error: "invalid_grant for drive-owner@example.com" });
    const mongoose = await serverMongoose();
    const app = (await import("../../../../server/app")).default;
    Object.defineProperty(mongoose.connection, "readyState", { get: () => 1, configurable: true });
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    api = `http://127.0.0.1:${(server.address() as any).port}/api`;
});
afterAll(() => server?.close());

/** client: a client address of its own (a fresh budget), sent as Render's proxies do. */
const get = (path: string, token?: string, client?: string) =>
    fetch(`${api}${path}`, { headers: {
        "x-client-secret": "test-client-secret",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...(client ? { "X-Forwarded-For": `${client}, 172.71.150.5, 10.28.153.94` } : {}),
    } });

describe("L6: error replies", () => {
    it("a cast error names the field, not the value", async () => {
        const r = await get("/db/part/id/abc");
        expect(r.status).toBe(400);
        const body = await r.json();
        expect(body.message).toBe("Invalid value for quantity");
        expect(body.fields).toEqual(["quantity"]);
        expect(JSON.stringify(body)).not.toContain("SECRET_VALUE");
    });
    it("GET /drive hides Drive's error and account from a member", async () => {
        const r = await get("/drive", memberToken);
        expect(r.status).toBe(503);
        const text = await r.text();
        expect(text).not.toContain("invalid_grant");
        expect(text).not.toContain("@example.com");
    });
    it("...but shows them to the admin", async () => {
        const r = await get("/drive", adminToken);
        expect(await r.text()).toContain("invalid_grant");
    });
});

describe("L8: reads without a session", () => {
    // Freeze Date only (timers and sockets stay real): a slow machine mustn't
    // refill the bucket while the test runs.
    beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"] }); });
    afterAll(() => { vi.useRealTimers(); });
    it("cost 1, or 20 for a whole list or a BOM tree", () => {
        expect(readLimiter.readCost("GET", "/part/id/x", {})).toBe(1);
        expect(readLimiter.readCost("GET", "/part/all", {})).toBe(20);
        expect(readLimiter.readCost("GET", "/part/all", { q: "plate" })).toBe(1);
        expect(readLimiter.readCost("GET", "/part/all", { limit: "100" })).toBe(1);
        expect(readLimiter.readCost("GET", "/bom/all", { after: "x" })).toBe(1);
        // Not paging parameters: listAll still returns everything (Sec's bypass).
        expect(readLimiter.readCost("GET", "/part/all", { x: "1" })).toBe(20);
        expect(readLimiter.readCost("GET", "/bom/all/", { search: "plate" })).toBe(20);
        expect(readLimiter.readCost("GET", "/workOrder/all", { bomID: "b" })).toBe(20);
        expect(readLimiter.readCost("GET", "/workOrder/summary", {})).toBe(20);
        expect(readLimiter.readCost("GET", "/PART/All", {})).toBe(20);
        expect(readLimiter.readCost("POST", "/Part/IDs", {})).toBe(1);
        expect(readLimiter.readCost("GET", "/bom/tree/x", {})).toBe(20);
        expect(readLimiter.readCost("POST", "/part/ids", {})).toBe(1);
        // Resolve costs by size: 1 + 1 per 25 items; a body it can't count costs the most.
        expect(readLimiter.readCost("POST", "/part/resolve", {}, { items: [] })).toBe(1);
        expect(readLimiter.readCost("POST", "/part/resolve", {}, { items: new Array(25).fill({}) })).toBe(2);
        expect(readLimiter.readCost("POST", "/part/resolve", {}, { items: new Array(26).fill({}) })).toBe(3);
        expect(readLimiter.readCost("POST", "/Part/Resolve/", {}, { items: new Array(500).fill({}) })).toBe(21);
        expect(readLimiter.readCost("POST", "/part/resolve", {}, { items: new Array(9999).fill({}) })).toBe(21);
        expect(readLimiter.readCost("POST", "/part/resolve", {}, undefined)).toBe(21);
        expect(readLimiter.readCost("POST", "/part/id/x", {})).toBe(0);
    });
    it("allow 60 whole lists at once, then 429 with Retry-After", async () => {
        const statuses: number[] = [];
        // A client no other test used: its budget starts full (1,200 = 60 x 20).
        const client = "198.51.100.60";
        for (let i = 0; i < 61; i++) statuses.push((await get(i % 2 ? "/db/part/all" : `/db/part/all?x=${i}`, undefined, client)).status);
        expect(statuses.slice(0, 60).every((s) => s === 200)).toBe(true);
        expect(statuses[60]).toBe(429);
        const r = await get("/db/part/all", undefined, client);
        expect(Number(r.headers.get("retry-after"))).toBeGreaterThan(0);
    });
    it("don't limit signed-in reads", async () => {
        expect((await get("/db/part/all", memberToken)).status).toBe(200);
    });
});
