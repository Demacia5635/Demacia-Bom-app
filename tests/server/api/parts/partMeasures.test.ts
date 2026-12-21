/**
 * The user's rule: "mass should only be gotten from Onshape and then be
 * readonly everywhere else". A part save may change mass or size only from
 * the extension: a signed-in extension session, or (while
 * EXTENSION_SIGNIN=optional) the extension's unsigned old rights. A website
 * session gets 400 MEASURED_IN_ONSHAPE; an unchanged value always passes.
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

describe("mass and size on part saves", () => {
    it("the website can't change them: 400 MEASURED_IN_ONSHAPE, nothing saved", async () => {
        for (const [as, body] of [["website", { mass: 13 }], ["website", { size: "100 × 50 × 8 mm" }], ["admin", { mass: 1 }], ["website", { mass: null }], ["website", { size: "" }]] as const) {
            const r = await save({ comments: "x", ...body }, as);
            expect(r.status).toBe(400);
            const reply = await r.json();
            expect(reply).toMatchObject({ code: "MEASURED_IN_ONSHAPE", message: "Mass and size come from Onshape: publish from the extension" });
            expect(reply.fields).toEqual([Object.keys(body)[0]]);
        }
        expect(writes).toEqual([]);
        expect(stored).toMatchObject({ mass: 12.5, size: "100 × 50 × 6 mm" });
    });
    it("an unchanged value passes the mass check (also as text, or spaced); the website then may send only comments and price", async () => {
        for (const body of [{ mass: 12.5, size: "100 × 50 × 6 mm" }, { mass: "12.5", size: " 100 × 50 × 6 mm " }]) {
            const r = await save({ comments: "c", ...body }, "website");
            expect(r.status).toBe(400);
            expect(await r.json()).toMatchObject({ code: "NOT_EDITABLE_ON_WEBSITE" });
        }
        expect((await save({ name: "Plate 2", mass: 12.5 }, "extension")).status).toBe(200);
        expect(stored!.name).toBe("Plate 2");
    });
    it("an empty value stays empty: a part without mass can be saved with mass null or \"\"", async () => {
        delete stored!.mass;
        expect((await save({ name: "Plate", mass: null }, "extension")).status).toBe(200);
        expect((await save({ name: "Plate", mass: "" }, "extension")).status).toBe(200);
        const r = await save({ comments: "c", mass: 3 }, "website");
        expect(r.status).toBe(400);
        expect(await r.json()).toMatchObject({ code: "MEASURED_IN_ONSHAPE" });
    });
    it("the signed-in extension changes them", async () => {
        const r = await save({ mass: 13.2, size: "100 × 50 × 8 mm" }, "extension");
        expect(r.status).toBe(200);
        expect(stored).toMatchObject({ mass: 13.2, size: "100 × 50 × 8 mm" });
    });
    it("an unsigned old extension (EXTENSION_SIGNIN=optional) still changes them", async () => {
        const r = await save({ mass: 14 }, "unsigned");
        expect(r.status).toBe(200);
        expect(stored!.mass).toBe(14);
    });
    it("a new part from the website can't bring a mass", async () => {
        stored = null;
        expect((await save({ name: "New", mass: 5 }, "website")).status).toBe(400);
        expect((await save({ name: "New", mass: 5 }, "extension")).status).toBe(201);
    });
});
