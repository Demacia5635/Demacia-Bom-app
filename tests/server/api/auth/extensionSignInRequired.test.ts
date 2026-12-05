/**
 * EXTENSION_SIGNIN=required (plan C, part 3): the extension's routes need a
 * session; the old rights (extension Origin or no Origin) get 401 and are
 * counted as refused. Reads stay open. A misspelled value stops the server.
 * ("optional", the default, is covered by auth.test.ts and unsignedWrites.test.ts.)
 */
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { serverMongoose } from "../../helpers/testApp";

// Loading the whole app (mongoose, googleapis...) can take well over the
// default 10 s hook limit on a busy machine (several test runs at once).
vi.setConfig({ hookTimeout: 120_000, testTimeout: 60_000 });

let server: Server;
let api = "";
let token = "";
let saved: any[] = [];
let flush: () => Promise<void>;

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.ADMIN_EMAIL = "admin@example.com";
    process.env.ALLOWED_EMAILS_FILES = "no-such-file.csv";
    process.env.EXTENSION_SIGNIN = "required";
    const session = await import("../../../../server/services/auth/session");
    token = session.createSession({ email: "admin@example.com", name: "A", role: "admin", client: "extension" }).token;
    ({ flushUnsignedWrites: flush } = await import("../../../../server/services/auth/unsignedWrites"));
    const UnsignedWrite = (await import("../../../../server/models/UnsignedWrite")).default as any;
    UnsignedWrite.bulkWrite = async (ops: any[]) => { saved.push(...ops); return {}; };
    const TelemetryEvent = (await import("../../../../server/models/TelemetryEvent")).default as any;
    TelemetryEvent.insertMany = async () => [];
    const Part = (await import("../../../../server/models/Part")).default as any;
    Part.find = () => ({ lean: async () => [], sort: () => ({ lean: async () => [] }) });
    const mongoose = await serverMongoose();
    const app = (await import("../../../../server/app")).default;
    Object.defineProperty(mongoose.connection, "readyState", { get: () => 1, configurable: true });
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    api = `http://127.0.0.1:${(server.address() as any).port}/api`;
});
afterAll(() => {
    server?.close();
    delete process.env.EXTENSION_SIGNIN;
});

const send = (path: string, method: string, headers: Record<string, string> = {}) => fetch(api + path, {
    method,
    headers: { "x-client-secret": "test-client-secret", "Content-Type": "application/json", ...headers },
    ...(method === "POST" ? { body: JSON.stringify({ events: [{ kind: "panel.open", at: new Date().toISOString() }] }) } : {}),
});

describe("EXTENSION_SIGNIN=required", () => {
    it("refuses the old rights: no Origin, and the extension's Origin", async () => {
        saved = [];
        for (const headers of [{}, { Origin: "moz-extension://1234-abcd" }] as Record<string, string>[]) {
            const r = await send("/telemetry/events", "POST", { ...headers, "X-Updated-By": "Noa" });
            expect(r.status).toBe(401);
            expect((await r.json()).code).toBe("SIGN_IN_REQUIRED");
        }
        const del = await send("/drive/file/id/abcdefghijklmnop", "DELETE");
        expect(del.status).toBe(401);
        await flush();
        expect(saved.every((op) => op.updateOne.filter.outcome === "refused")).toBe(true);
        expect(saved.reduce((sum, op) => sum + op.updateOne.update.$inc.count, 0)).toBe(3);
    });
    it("accepts a signed-in request, from the extension or the hosted panel (website origin)", async () => {
        for (const headers of [{ Origin: "moz-extension://1234-abcd" }, { Origin: "http://localhost:5173" }, {}] as Record<string, string>[]) {
            const r = await send("/telemetry/events", "POST", { ...headers, Authorization: `Bearer ${token}` });
            expect(r.status).toBeLessThan(300);
        }
    });
    it("keeps reads open without signing in", async () => {
        const r = await send("/db/part/all", "GET");
        expect(r.status).toBe(200);
    });
});

describe("a misspelled EXTENSION_SIGNIN", () => {
    it("stops the server at startup", async () => {
        vi.resetModules();
        process.env.EXTENSION_SIGNIN = "requried";
        await expect(import("../../../../server/config")).rejects.toThrow(/EXTENSION_SIGNIN must be/);
        process.env.EXTENSION_SIGNIN = "required";
    });
});
