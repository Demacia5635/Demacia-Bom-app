/**
 * Bom.publishedAt: when the extension's publish last saved the BOM. Set by the
 * server only on a save from the extension (its session, or unsigned from its
 * Origin) whose body says `published: true`; the flag isn't stored, a body's
 * publishedAt is ignored, any other save leaves it, and it's not audited.
 */
import { mkdtempSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { serverMongoose } from "../../helpers/testApp";

vi.setConfig({ hookTimeout: 120_000, testTimeout: 60_000 });

type Rec = Record<string, any>;
const D = "0123456789abcdef01234567", W = "89abcdef0123456789abcdef", E = "fedcba9876543210fedcba98";
const ID = `${D}_w_${W}_${E}_JHD`;
const FIREFOX = "moz-extension://1234-abcd";
const HOSTED_PANEL = "http://localhost:5173";
let server: Server;
let api = "";
let extensionToken = "";
let websiteToken = "";
let bom: Rec | null = null;
let audits: Rec[] = [];

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.ADMIN_EMAIL = "admin@example.com";
    const emails = join(mkdtempSync(join(tmpdir(), "emails-")), "allowed.csv");
    writeFileSync(emails, ["email,name", "member@example.com,Member", ""].join("\n"));
    process.env.ALLOWED_EMAILS_FILE = emails;
    const session = await import("../../../../server/services/auth/session");
    extensionToken = session.createSession({ email: "member@example.com", name: "Member", role: "member", client: "extension" }).token;
    websiteToken = session.createSession({ email: "member@example.com", name: "Member", role: "member", client: "website" }).token;
    const none = (): any => ({ lean: async () => [], sort: () => none(), limit: () => none() });
    const Bom = (await import("../../../../server/models/Bom")).default as any;
    Bom.findOne = () => ({ lean: async () => (bom ? structuredClone(bom) : null) });
    Bom.find = (q: Rec) => ({ lean: async () => (q?.id?.$in && bom && q.id.$in.includes(bom.id) ? [structuredClone(bom)] : []), sort: () => none(), limit: () => none() });
    Bom.findOneAndUpdate = (_q: unknown, update: Rec) => {
        const created = !bom;
        bom = { ...(bom ?? {}), ...update.$set };
        return { value: structuredClone(bom), lastErrorObject: { updatedExisting: !created } };
    };
    const Part = (await import("../../../../server/models/Part")).default as any;
    Part.find = () => none();
    ((await import("../../../../server/models/Event")).default as any).create = async (e: Rec) => e;
    ((await import("../../../../server/models/AuditEntry")).default as any).create = async (a: Rec) => { audits.push(a); return a; };
    ((await import("../../../../server/models/UnsignedWrite")).default as any).bulkWrite = async () => ({});
    const mongoose = await serverMongoose();
    const app = (await import("../../../../server/app")).default;
    Object.defineProperty(mongoose.connection, "readyState", { get: () => 1, configurable: true });
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    api = `http://127.0.0.1:${(server.address() as any).port}/api`;
});
afterAll(() => server?.close());
beforeEach(() => {
    bom = { id: ID, name: "Gearbox", parts: [], subAssemblies: [], partType: "regular" };
    audits = [];
});

const save = (body: Rec, opts: { token?: string; origin?: string } = {}) => fetch(`${api}/db/bom/id/${ID}`, {
    method: "POST",
    headers: {
        "x-client-secret": "test-client-secret",
        "Content-Type": "application/json",
        "X-Updated-By": "Dana",
        ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}),
        ...(opts.origin ? { Origin: opts.origin } : {}),
    },
    body: JSON.stringify(body),
});
const recent = (value: unknown) => typeof value === "object" && value instanceof Date && Date.now() - value.getTime() < 60_000;

describe("Bom.publishedAt", () => {
    it("an extension session's save with published: true sets it (Chrome's hosted panel: the website's origin)", async () => {
        const r = await save({ comments: "a", published: true }, { token: extensionToken, origin: HOSTED_PANEL });
        expect(r.status).toBe(200);
        expect(recent(bom!.publishedAt)).toBe(true);
        expect("published" in bom!).toBe(false);
        // Returned with the record.
        expect(typeof (await r.json()).publishedAt).toBe("string");
    });
    it("an unsigned save from the extension's Origin with the flag sets it", async () => {
        expect((await save({ comments: "a", published: true }, { origin: FIREFOX })).status).toBe(200);
        expect(recent(bom!.publishedAt)).toBe(true);
    });
    it("without the flag, or with anything but true, it's left as it was", async () => {
        const old = new Date("2026-12-01T00:00:00Z");
        bom!.publishedAt = old;
        for (const published of [undefined, false, "true", 1]) {
            expect((await save({ comments: "b", ...(published === undefined ? {} : { published }) }, { token: extensionToken })).status).toBe(200);
            expect(bom!.publishedAt).toBe(old);
            expect("published" in bom!).toBe(false);
        }
    });
    it("unsigned without the extension's Origin: the flag is ignored", async () => {
        expect((await save({ comments: "c", published: true })).status).toBe(200);
        expect(bom!.publishedAt).toBeUndefined();
    });
    it("a body's publishedAt is ignored", async () => {
        expect((await save({ comments: "d", publishedAt: "2030-01-01T00:00:00Z" }, { token: extensionToken })).status).toBe(200);
        expect(bom!.publishedAt).toBeUndefined();
        expect((await save({ comments: "e", publishedAt: "2030-01-01T00:00:00Z", published: true }, { token: extensionToken })).status).toBe(200);
        expect(recent(bom!.publishedAt)).toBe(true);
    });
    it("a website session still can't save BOMs, flag or not", async () => {
        const r = await save({ comments: "f", published: true }, { token: websiteToken, origin: HOSTED_PANEL });
        expect(r.status).toBe(400);
        expect(bom!.publishedAt).toBeUndefined();
    });
    it("not in the audit log: a publish that changes nothing else logs no change", async () => {
        bom!.comments = "same";
        expect((await save({ comments: "same", published: true }, { token: extensionToken })).status).toBe(200);
        expect(recent(bom!.publishedAt)).toBe(true);
        await new Promise((r) => setTimeout(r, 50));
        expect(audits.flatMap((a) => a.changes ?? []).map((c: Rec) => c.field)).not.toContain("publishedAt");
    });
});
