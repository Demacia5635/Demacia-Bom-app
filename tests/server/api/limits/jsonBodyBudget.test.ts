/**
 * Security review H2: a write's JSON bytes count against the per-IP budget
 * even without Content-Length (a chunked body used to count as 0). Checked on
 * the verify hook itself and with real chunked 2 MB BOM saves until the
 * 30 MB budget runs out.
 */
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { serverMongoose } from "../../helpers/testApp";

// Loading the whole app (mongoose, googleapis...) can take well over the
// default 10 s hook limit on a busy machine (several test runs at once).
vi.setConfig({ hookTimeout: 120_000, testTimeout: 60_000 });

const D = "0123456789abcdef01234567", W = "89abcdef0123456789abcdef", E = "fedcba9876543210fedcba98";
let server: Server;
let api = "";
let limiter: typeof import("../../../../server/services/limits/writeLimiter");

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.ALLOWED_EMAILS_FILES = "no-such-file.csv";
    limiter = await import("../../../../server/services/limits/writeLimiter");
    const none = (): any => ({ lean: async () => null, sort: () => none(), limit: () => none() });
    const Bom = (await import("../../../../server/models/Bom")).default as any;
    Bom.findOne = none;
    Bom.find = () => ({ lean: async () => [], sort: () => ({ lean: async () => [] }) });
    Bom.findOneAndUpdate = (_q: unknown, update: any) => ({ value: { id: "x", ...update.$set }, lastErrorObject: { updatedExisting: false } });
    for (const path of ["../../../../server/models/AuditEntry", "../../../../server/models/Event"]) ((await import(path)).default as any).create = async () => ({});
    ((await import("../../../../server/models/UnsignedWrite")).default as any).bulkWrite = async () => ({});
    const mongoose = await serverMongoose();
    const app = (await import("../../../../server/app")).default;
    Object.defineProperty(mongoose.connection, "readyState", { get: () => 1, configurable: true });
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    api = `http://127.0.0.1:${(server.address() as any).port}/api`;
});
afterAll(() => server?.close());

const fakeRequest = (ip: string, path = "/api/db/bom/id/x", method = "POST") => ({ method, path, originalUrl: path, ip, socket: {} }) as any;
const fakeResponse = (charged?: number) => ({ locals: charged === undefined ? {} : { chargedJsonBytes: charged }, headers: {} as Record<string, string>, setHeader(name: string, value: string) { this.headers[name] = value; } }) as any;

describe("chargeJsonBody (express.json's verify hook)", () => {
    it("charges nothing more when Content-Length was already charged", () => {
        expect(() => limiter.chargeJsonBody(fakeRequest("10.0.0.1"), fakeResponse(31 * 1024 * 1024), Buffer.alloc(31 * 1024 * 1024))).not.toThrow();
    });
    it("refuses a chunked body bigger than the whole budget with 429 and Retry-After", () => {
        const res = fakeResponse();
        let error: any;
        try {
            limiter.chargeJsonBody(fakeRequest("10.0.0.2"), res, Buffer.alloc(31 * 1024 * 1024));
        } catch (err) {
            error = err;
        }
        expect(error?.status).toBe(429);
        expect(Number(res.headers["Retry-After"])).toBeGreaterThan(0);
    });
    it("doesn't charge the read-only batch lookups", () => {
        expect(() => limiter.chargeJsonBody(fakeRequest("10.0.0.3", "/api/db/part/ids"), fakeResponse(), Buffer.alloc(31 * 1024 * 1024))).not.toThrow();
    });
});

describe("chunked BOM saves through the app", () => {
    it("run out of budget after about 30 MB", async () => {
        const body = JSON.stringify({ name: "Robot", comments: "x".repeat(2 * 1024 * 1024 - 100) });
        const statuses: number[] = [];
        for (let i = 0; i < 20; i++) {
            const bytes = new TextEncoder().encode(body);
            const stream = new ReadableStream({ start(controller) { controller.enqueue(bytes); controller.close(); } });
            const r = await fetch(`${api}/db/bom/id/${D}_w_${W}_${E}_B${i}`, {
                method: "POST",
                headers: { "x-client-secret": "test-client-secret", "Content-Type": "application/json" },
                body: stream,
                duplex: "half",
            } as RequestInit);
            statuses.push(r.status);
            if (r.status === 429) break;
        }
        // Each request really was chunked (no Content-Length) and still counted.
        expect(statuses.at(-1)).toBe(429);
        expect(statuses.filter((s) => s < 300).length).toBeGreaterThanOrEqual(13);
        expect(statuses.filter((s) => s < 300).length).toBeLessThanOrEqual(15);
    });
});
