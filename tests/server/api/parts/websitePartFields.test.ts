/**
 * Issue #42 / security review D2: a website session may change a part's
 * comments and price only. Anything else (name, catalog number, partType,
 * files, description...) is refused with 400 NOT_EDITABLE_ON_WEBSITE and
 * nothing is saved; price must be a number from 0 to 1,000,000, comments at
 * most 4000 characters. The extension's publish (same route, extension
 * session or unsigned) isn't limited.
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
const D = "0123456789abcdef01234567", W = "89abcdef0123456789abcdef", E = "fedcba9876543210fedcba98";
const PART_ID = `${D}_w_${W}_${E}_JHD`;
let server: Server;
let api = "";
let websiteToken = "";
let adminToken = "";
let extensionToken = "";
let stored: Rec | null = null;
let writes: Rec[] = [];

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.ADMIN_EMAIL = "admin@example.com";
    const emails = join(mkdtempSync(join(tmpdir(), "emails-")), "allowed.csv");
    writeFileSync(emails, ["email,name", "member@example.com,Member", ""].join("\n"));
    process.env.ALLOWED_EMAILS_FILE = emails;
    const session = await import("../../../../server/services/auth/session");
    websiteToken = session.createSession({ email: "member@example.com", name: "Member", role: "member", client: "website" }).token;
    adminToken = session.createSession({ email: "admin@example.com", name: "Admin", role: "admin", client: "website" }).token;
    extensionToken = session.createSession({ email: "member@example.com", name: "Member", role: "member", client: "extension" }).token;
    const none = (): any => ({ lean: async () => [], sort: () => none(), limit: () => none() });
    const Part = (await import("../../../../server/models/Part")).default as any;
    Part.findOne = () => ({ lean: async () => (stored ? structuredClone(stored) : null) });
    Part.find = none;
    Part.findOneAndUpdate = (_q: unknown, update: Rec) => {
        writes.push(update.$set);
        const created = !stored;
        stored = { ...(stored ?? {}), ...update.$set };
        return { value: structuredClone(stored), lastErrorObject: { updatedExisting: !created } };
    };
    const Bom = (await import("../../../../server/models/Bom")).default as any;
    Bom.find = none;
    Bom.findOne = () => ({ lean: async () => null });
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
beforeEach(() => {
    stored = { id: PART_ID, name: "Plate", revision: 1, mass: 12.5, size: "100 × 50 × 6 mm", material: "Aluminum 6061" };
    writes = [];
});

/** A part save, as the website (session), the admin, the signed-in extension or an unsigned old extension (no Origin). */
const save = (body: Rec, as: "website" | "admin" | "extension" | "unsigned") => fetch(`${api}/db/part/id/${PART_ID}`, {
    method: "POST",
    headers: {
        "x-client-secret": "test-client-secret",
        "Content-Type": "application/json",
        ...(as === "unsigned" ? {} : { Authorization: `Bearer ${{ website: websiteToken, admin: adminToken, extension: extensionToken }[as]}` }),
    },
    body: JSON.stringify(body),
});

describe("part saves from the website", () => {
    it("saves comments and price", async () => {
        const r = await save({ comments: "Anodize black", price: 12.5 }, "website");
        expect(r.status).toBe(200);
        expect(stored).toMatchObject({ comments: "Anodize black", price: 12.5, name: "Plate" });
        expect((await save({ price: "7" }, "website")).status).toBe(200);
        expect(stored!.price).toBe(7);
        expect((await save({ price: null, comments: null }, "website")).status).toBe(200);
        expect(stored).toMatchObject({ price: null, comments: "" });
    });
    it("refuses every other field, for members and the admin, and saves nothing", async () => {
        const others: Rec[] = [
            { name: "Other" }, { catalogNumber: "D-100" }, { partType: "purchased" }, { description: "x" },
            { stlLink: "abc" }, { parasolidLink: "abc" }, { avatarID: "abc" }, { engineer: "Dana" }, { material: "Steel" },
            { vendor: "WCP" }, { isStandardContent: true }, { markedStandard: true }, { wantStl: false }, { onshapeURL: "x" },
        ];
        for (const as of ["website", "admin"] as const) {
            for (const extra of others) {
                const r = await save({ comments: "ok", ...extra }, as);
                expect(r.status).toBe(400);
                const reply = await r.json();
                expect(reply).toMatchObject({ code: "NOT_EDITABLE_ON_WEBSITE" });
                expect(reply.fields).toEqual(Object.keys(extra));
            }
        }
        expect(writes).toEqual([]);
        // Server-owned fields (revision, catalogKey...) are dropped from every save, as before.
        expect((await save({ comments: "ok", revision: 9 }, "website")).status).toBe(200);
        expect(stored!.revision).toBe(1);
    });
    it("checks the price: a finite number from 0 to 1,000,000", async () => {
        for (const price of [-1, 1_000_001, "abc", "", true, [], {}]) {
            const r = await save({ price }, "website");
            expect(r.status).toBe(400);
            expect(await r.json()).toMatchObject({ code: "BAD_PRICE", fields: ["price"] });
        }
        expect(writes).toEqual([]);
        expect((await save({ price: 0 }, "website")).status).toBe(200);
        expect((await save({ price: 1_000_000 }, "website")).status).toBe(200);
    });
    it("caps comments at 4000 characters and wants text", async () => {
        const long = await save({ comments: "x".repeat(4001) }, "website");
        expect(long.status).toBe(400);
        expect(await long.json()).toMatchObject({ code: "TEXT_TOO_LONG", fields: ["comments"], max: 4000 });
        const notText = await save({ comments: 5 }, "website");
        expect(notText.status).toBe(400);
        expect(await notText.json()).toMatchObject({ code: "BAD_COMMENTS" });
        expect(writes).toEqual([]);
        expect((await save({ comments: "x".repeat(4000) }, "website")).status).toBe(200);
    });
    it("can't create a part: 404", async () => {
        stored = null;
        const r = await save({ comments: "new" }, "website");
        expect(r.status).toBe(404);
        expect(await r.json()).toMatchObject({ code: "PART_NOT_FOUND" });
        expect(writes).toEqual([]);
    });
    it("the extension's publish still saves any field, signed in or unsigned", async () => {
        expect((await save({ name: "Plate B", catalogNumber: "D-7", description: "d", comments: "c" }, "extension")).status).toBe(200);
        expect(stored).toMatchObject({ name: "Plate B", catalogNumber: "D-7", description: "d" });
        expect((await save({ name: "Plate C" }, "unsigned")).status).toBe(200);
        expect(stored!.name).toBe("Plate C");
    });
});
