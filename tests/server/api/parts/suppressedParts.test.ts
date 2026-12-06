/**
 * Suppressed Part Studio parts (extension 6.1.1), shared team-wide:
 * GET /db/suppressed?documentID=&elementID= -> { partIDs },
 * POST /db/suppressed { documentID, elementID, partID, suppressed, by? } -> { ok: true }.
 * Members only; idempotent.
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
const D = "0123456789abcdef01234567", E = "fedcba9876543210fedcba98", OTHER = "89abcdef0123456789abcdef";
let server: Server;
let api = "";
let memberToken = "";
/** The suppressedParts collection, by _id. */
let docs = new Map<string, Rec>();

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    const emails = join(mkdtempSync(join(tmpdir(), "emails-")), "allowed.csv");
    writeFileSync(emails, ["email,name", "member@example.com,Member", ""].join("\n"));
    process.env.ALLOWED_EMAILS_FILE = emails;
    const session = await import("../../../../server/services/auth/session");
    memberToken = session.createSession({ email: "member@example.com", name: "Member", role: "member", client: "extension" }).token;
    const SuppressedPart = (await import("../../../../server/models/SuppressedPart")).default as any;
    SuppressedPart.find = (filter: Rec, projection: Rec) => {
        expect(projection).toEqual({ _id: 0, partID: 1 });
        const found = [...docs.values()].filter((d) => d.documentID === filter.documentID && d.elementID === filter.elementID);
        return { lean: async () => found.map((d) => ({ partID: d.partID })) };
    };
    SuppressedPart.updateOne = async (filter: Rec, update: Rec, options: Rec) => {
        expect(options).toEqual({ upsert: true });
        docs.set(filter._id, { _id: filter._id, ...docs.get(filter._id), ...update.$set });
        return {};
    };
    SuppressedPart.deleteOne = async (filter: Rec) => {
        docs.delete(filter._id);
        return {};
    };
    for (const path of ["../../../../server/models/AuditEntry", "../../../../server/models/Event"]) ((await import(path)).default as any).create = async () => ({});
    const mongoose = await serverMongoose();
    const app = (await import("../../../../server/app")).default;
    Object.defineProperty(mongoose.connection, "readyState", { get: () => 1, configurable: true });
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    api = `http://127.0.0.1:${(server.address() as any).port}/api`;
});
afterAll(() => server?.close());
beforeEach(() => {
    docs = new Map();
});

const auth = (signedIn: boolean) => ({ "x-client-secret": "test-client-secret", ...(signedIn ? { Authorization: `Bearer ${memberToken}` } : {}) });
const list = (documentID: string, elementID: string, signedIn = true) =>
    fetch(`${api}/db/suppressed?documentID=${encodeURIComponent(documentID)}&elementID=${encodeURIComponent(elementID)}`, { headers: auth(signedIn) });
const set = (body: unknown, signedIn = true) => fetch(`${api}/db/suppressed`, {
    method: "POST",
    headers: { ...auth(signedIn), "Content-Type": "application/json" },
    body: JSON.stringify(body),
});

describe("suppressed Part Studio parts", () => {
    it("suppress, list, unsuppress", async () => {
        expect(await (await list(D, E)).json()).toEqual({ partIDs: [] });
        for (const partID of ["JHD", "JFC"]) {
            const r = await set({ documentID: D, elementID: E, partID, suppressed: true, by: "Noa Levi" });
            expect(r.status).toBe(200);
            expect(await r.json()).toEqual({ ok: true });
        }
        await set({ documentID: D, elementID: OTHER, partID: "JKA", suppressed: true });
        expect(await (await list(D, E)).json()).toEqual({ partIDs: ["JFC", "JHD"] });
        expect(docs.get(`${D}_${E}_JHD`)).toMatchObject({ documentID: D, elementID: E, partID: "JHD", by: "Noa Levi" });
        expect(docs.get(`${D}_${E}_JHD`)!.at).toBeInstanceOf(Date);

        expect((await set({ documentID: D, elementID: E, partID: "JHD", suppressed: false })).status).toBe(200);
        expect(await (await list(D, E)).json()).toEqual({ partIDs: ["JFC"] });
        expect(await (await list(D, OTHER)).json()).toEqual({ partIDs: ["JKA"] });
    });
    it("is idempotent: suppressing twice keeps one, unsuppressing a missing one is ok", async () => {
        await set({ documentID: D, elementID: E, partID: "JHD", suppressed: true, by: "Noa" });
        await set({ documentID: D, elementID: E, partID: "JHD", suppressed: true, by: "Dan" });
        expect(docs.size).toBe(1);
        expect(docs.get(`${D}_${E}_JHD`)!.by).toBe("Dan");
        const r = await set({ documentID: D, elementID: E, partID: "NOPE", suppressed: false });
        expect(r.status).toBe(200);
        expect(docs.size).toBe(1);
    });
    it("without by: the signed-in name", async () => {
        await set({ documentID: D, elementID: E, partID: "JHD", suppressed: true });
        expect(docs.get(`${D}_${E}_JHD`)!.by).toBe("Member");
    });
    it("bad input: 400 with fields, nothing saved", async () => {
        const good = { documentID: D, elementID: E, partID: "JHD", suppressed: true };
        for (const [bad, field] of [
            [{ documentID: "abc" }, "documentID"],
            [{ elementID: D.toUpperCase() }, "elementID"],
            [{ documentID: { $ne: "" } }, "documentID"],
            [{ partID: "" }, "partID"],
            [{ partID: "x".repeat(301) }, "partID"],
            [{ partID: 7 }, "partID"],
            [{ suppressed: "yes" }, "suppressed"],
            [{ suppressed: undefined }, "suppressed"],
            [{ by: 5 }, "by"],
        ] as const) {
            const r = await set({ ...good, ...bad });
            expect(r.status).toBe(400);
            expect((await r.json()).fields).toContain(field);
        }
        expect((await set({ ...good, partID: "x".repeat(300) })).status).toBe(200);
        expect(docs.size).toBe(1);
        for (const [d, e] of [["abc", E], [D, ""], [D, `${E}0`]]) expect((await list(d, e)).status).toBe(400);
        expect((await fetch(`${api}/db/suppressed?documentID=${D}`, { headers: auth(true) })).status).toBe(400);
        expect((await fetch(`${api}/db/suppressed?documentID=${D}&documentID=${D}&elementID=${E}`, { headers: auth(true) })).status).toBe(400);
    });
    it("members only: 401 without a session", async () => {
        expect((await list(D, E, false)).status).toBe(401);
        expect((await set({ documentID: D, elementID: E, partID: "JHD", suppressed: true }, false)).status).toBe(401);
        expect(docs.size).toBe(0);
    });
});
