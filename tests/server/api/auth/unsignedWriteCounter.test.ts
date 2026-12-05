/**
 * The counter of the extension's writes made without signing in (plan C,
 * part 4): how a write is labelled, that the counts are summed in memory and
 * saved in one bulk write, the 7-day summary for #/server, and that a real
 * unsigned extension request is counted while a signed-in one isn't.
 */
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { serverMongoose } from "../../helpers/testApp";

// Loading the whole app (mongoose, googleapis...) can take well over the
// default 10 s hook limit on a busy machine (several test runs at once).
vi.setConfig({ hookTimeout: 120_000, testTimeout: 60_000 });

let mod: typeof import("../../../../server/services/auth/unsignedWrites");
let session: typeof import("../../../../server/services/auth/session");
let UnsignedWrite: any;
let server: Server;
let api = "";
let saved: any[] = [];

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.ADMIN_EMAIL = "admin@example.com";
    process.env.ALLOWED_EMAILS_FILES = "no-such-file.csv";
    mod = await import("../../../../server/services/auth/unsignedWrites");
    session = await import("../../../../server/services/auth/session");
    UnsignedWrite = (await import("../../../../server/models/UnsignedWrite")).default;
    UnsignedWrite.bulkWrite = async (ops: any[]) => { saved.push(...ops); return {}; };
    const TelemetryEvent = (await import("../../../../server/models/TelemetryEvent")).default as any;
    TelemetryEvent.insertMany = async () => [];
    const mongoose = await serverMongoose();
    const app = (await import("../../../../server/app")).default;
    Object.defineProperty(mongoose.connection, "readyState", { get: () => 1, configurable: true });
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    api = `http://127.0.0.1:${(server.address() as any).port}/api`;
});
afterAll(() => server?.close());

const CHROME_UA = "Mozilla/5.0 (Windows NT 10.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
const FIREFOX_UA = "Mozilla/5.0 (Windows NT 10.0; rv:133.0) Gecko/20100101 Firefox/133.0";

describe("labels", () => {
    it("names the source", () => {
        expect(mod.sourceOf("chrome-extension://abc", CHROME_UA)).toBe("Chrome extension");
        expect(mod.sourceOf("moz-extension://abc", FIREFOX_UA)).toBe("Firefox extension");
        expect(mod.sourceOf(undefined, FIREFOX_UA)).toBe("no Origin (Firefox)");
        expect(mod.sourceOf(undefined, "curl/8.0")).toBe("no Origin (other browser)");
    });
    it("drops IDs from the route", () => {
        expect(mod.routeOf("POST", "/db/part/id/0123456789abcdef01234567_w_x")).toBe("POST /db/part/id");
        expect(mod.routeOf("POST", "/db/bom/d/0123456789abcdef01234567/wvmT/w")).toBe("POST /db/bom/d");
        expect(mod.routeOf("DELETE", "/drive/staging/11111111-2222-4333-8444-555555555555")).toBe("DELETE /drive/staging/:id");
        expect(mod.routeOf("POST", "/telemetry/events")).toBe("POST /telemetry/events");
    });
    it("reads the X-Updated-By name", () => {
        expect(mod.whoOf(encodeURIComponent("נועה כהן"))).toBe("נועה כהן");
        expect(mod.whoOf("Noa%ZZ")).toBe("Noa%ZZ");
        expect(mod.whoOf("a\u0000b")).toBe("ab");
        expect(mod.whoOf(undefined)).toBe("");
    });
});

const fakeReq = (headers: Record<string, string>, method = "POST", path = "/db/part/id/x") =>
    ({ method, path, get: (name: string) => headers[name] ?? headers[name.toLowerCase()] }) as any;

describe("counting and saving", () => {
    it("sums equal writes in memory and saves them in one bulk write", async () => {
        saved = [];
        const at = new Date("2026-12-01T10:00:00Z");
        for (let i = 0; i < 3; i++) mod.countUnsignedWrite(fakeReq({ Origin: "chrome-extension://abc", "User-Agent": CHROME_UA, "X-Updated-By": "Noa" }), "allowed", at);
        mod.countUnsignedWrite(fakeReq({ "User-Agent": FIREFOX_UA }), "allowed", at);
        await mod.flushUnsignedWrites();
        expect(saved).toHaveLength(2);
        const chrome = saved.find((op) => op.updateOne.filter.source === "Chrome extension").updateOne;
        expect(chrome.filter).toEqual({ day: "2026-12-01", source: "Chrome extension", route: "POST /db/part/id", who: "Noa", outcome: "allowed" });
        expect(chrome.update.$inc.count).toBe(3);
        expect(chrome.upsert).toBe(true);
        saved = [];
        await mod.flushUnsignedWrites();
        expect(saved).toHaveLength(0);
    });
});

describe("the #/server summary", () => {
    it("sums the last 7 days by source, name and route", async () => {
        const now = new Date("2026-12-08T12:00:00Z");
        let asked: any;
        UnsignedWrite.find = (filter: any) => {
            asked = filter;
            return { lean: async () => [
                { source: "Chrome extension", route: "POST /db/part/id", who: "Noa", outcome: "allowed", count: 5, lastAt: new Date("2026-12-07T09:00:00Z") },
                { source: "Chrome extension", route: "POST /db/bom/id", who: "Noa", outcome: "allowed", count: 1, lastAt: new Date("2026-12-08T11:00:00Z") },
                { source: "no Origin (Firefox)", route: "POST /db/part/id", who: "Dan", outcome: "refused", count: 2, lastAt: new Date("2026-12-02T08:00:00Z") },
                { source: "Firefox extension", route: "POST /db/part/id", who: "Noa", outcome: "allowed", count: 1, lastAt: new Date("2026-12-03T08:00:00Z") },
            ] };
        };
        const stats = await mod.unsignedWriteStats(now);
        expect(asked).toEqual({ day: { $gte: "2026-12-02" } });
        expect(stats.total).toBe(9);
        expect(stats.refused).toBe(2);
        expect(stats.lastAt).toBe("2026-12-08T11:00:00.000Z");
        // Noa used two browsers: two rows.
        expect(stats.byWho.find((w) => w.who === "Noa" && w.source === "Firefox extension")?.count).toBe(1);
        expect(stats.bySource[0]).toEqual({ source: "Chrome extension", count: 6, lastAt: "2026-12-08T11:00:00.000Z" });
        expect(stats.byWho.map((w) => [w.who, w.source, w.count])).toEqual([["Noa", "Chrome extension", 6], ["Dan", "no Origin (Firefox)", 2], ["Noa", "Firefox extension", 1]]);
        expect(stats.byRoute[0]).toMatchObject({ route: "POST /db/part/id", count: 8 });
    });
    it("is empty with no unsigned writes", async () => {
        UnsignedWrite.find = () => ({ lean: async () => [] });
        const stats = await mod.unsignedWriteStats();
        expect(stats).toMatchObject({ total: 0, refused: 0, lastAt: null, bySource: [] });
    });
});

describe("through the app", () => {
    const telemetry = (headers: Record<string, string>) => fetch(`${api}/telemetry/events`, {
        method: "POST",
        headers: { "x-client-secret": "test-client-secret", "Content-Type": "application/json", ...headers },
        body: JSON.stringify({ events: [{ kind: "panel.open", at: new Date().toISOString() }] }),
    });
    it("counts an unsigned extension write, not a signed-in one", async () => {
        saved = [];
        expect((await telemetry({ "User-Agent": FIREFOX_UA })).status).toBeLessThan(300);
        const { token } = session.createSession({ email: "admin@example.com", name: "A", role: "admin", client: "extension" });
        expect((await telemetry({ Authorization: `Bearer ${token}`, Origin: "http://localhost:5173" })).status).toBeLessThan(300);
        // Counted on the response's "finish", which can come just after the
        // client has the reply: flush until it's there.
        await vi.waitFor(async () => {
            await mod.flushUnsignedWrites();
            expect(saved).toHaveLength(1);
        }, { timeout: 30_000, interval: 10 });
        expect(saved[0].updateOne.filter).toMatchObject({ source: "no Origin (Firefox)", route: "POST /telemetry/events", outcome: "allowed" });
        expect(saved[0].updateOne.update.$inc.count).toBe(1);
    });
    it("doesn't count an unsigned write the route refuses (nothing was written)", async () => {
        saved = [];
        const badUpload = await fetch(`${api}/drive/file/name/x.exe/mime/${encodeURIComponent("application/x-msdownload")}`, {
            method: "POST",
            headers: { "x-client-secret": "test-client-secret", "Content-Type": "application/octet-stream", "User-Agent": CHROME_UA },
            body: "x",
        });
        expect(badUpload.status).toBe(415);
        const badTelemetry = await fetch(`${api}/telemetry/events`, {
            method: "POST",
            headers: { "x-client-secret": "test-client-secret", "Content-Type": "application/json", "User-Agent": CHROME_UA },
            body: JSON.stringify({ events: "not a list" }),
        });
        expect(badTelemetry.status).toBe(400);
        await mod.flushUnsignedWrites();
        expect(saved).toHaveLength(0);
    });
});
