/**
 * The STL units marker (stlUnitsSave.ts): STLs made before the millimetre fix
 * were in metres (units=meter); the panel sends stlUnits "mm" with a millimetre STL, and
 * parts without the marker get their STL exported again.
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
const OLD_STL = "oldStlFile0000000001", NEW_STL = "newStlFile0000000002";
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
        writes.push(update);
        const created = !stored;
        stored = { ...(stored ?? {}), ...update.$set };
        for (const key of Object.keys(update.$unset ?? {})) delete stored![key];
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
    stored = { id: PART_ID, name: "Plate", revision: 1, stlLink: OLD_STL };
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

describe("stlUnits on part saves", () => {
    it("\"mm\" with a new STL marks it", async () => {
        expect((await save({ stlLink: NEW_STL, stlUnits: "mm" }, "extension")).status).toBe(200);
        expect(stored).toMatchObject({ stlLink: NEW_STL, stlUnits: "mm" });
    });
    it("a new STL from an older panel (no stlUnits) stays unmarked, and drops a stored marker", async () => {
        stored!.stlUnits = "mm";
        expect((await save({ stlLink: NEW_STL }, "extension")).status).toBe(200);
        expect(stored!.stlLink).toBe(NEW_STL);
        expect(stored!.stlUnits).toBeUndefined();
    });
    it("\"mm\" can't relabel a metre STL (link unchanged or not sent); a stored \"mm\" is kept", async () => {
        expect((await save({ stlLink: OLD_STL, stlUnits: "mm" }, "extension")).status).toBe(200);
        expect((await save({ name: "Plate", stlUnits: "mm" }, "extension")).status).toBe(200);
        expect(stored!.stlUnits).toBeUndefined();
        stored!.stlUnits = "mm";
        expect((await save({ stlLink: OLD_STL, stlUnits: "mm" }, "extension")).status).toBe(200);
        expect((await save({ name: "Plate" }, "extension")).status).toBe(200);
        expect(stored!.stlUnits).toBe("mm");
    });
    it("\"\" or a cleared STL removes it", async () => {
        stored!.stlUnits = "mm";
        expect((await save({ stlUnits: "" }, "extension")).status).toBe(200);
        expect(stored!.stlUnits).toBeUndefined();
        stored!.stlUnits = "mm";
        expect((await save({ stlLink: "" }, "extension")).status).toBe(200);
        expect(stored!.stlUnits).toBeUndefined();
    });
    it("anything else is 400 BAD_STL_UNITS, nothing saved", async () => {
        for (const stlUnits of ["inch", "MM", 1, null, ["mm"], { $ne: 1 }]) {
            const r = await save({ stlLink: NEW_STL, stlUnits }, "extension");
            expect(r.status).toBe(400);
            expect(await r.json()).toMatchObject({ code: "BAD_STL_UNITS", fields: ["stlUnits"] });
        }
        expect(writes).toEqual([]);
    });
    it("the website can't send it", async () => {
        const r = await save({ comments: "x", stlUnits: "mm" }, "website");
        expect(r.status).toBe(400);
        expect(writes).toEqual([]);
    });
});
