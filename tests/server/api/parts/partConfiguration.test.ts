/**
 * One record per size of a configured part: a part save accepts and stores
 * onshapeID.configuration (text, at most 500 characters, no control
 * characters), and a new record's id may end in "_c" + 8 hex.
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
const ID = `${D}_v_${W}_${E}_JHD_c1a2b3c4d`;
const onshapeID = (configuration?: unknown) => ({ documentID: D, wvmType: "v", wvmID: W, elementID: E, partID: "JHD", ...(configuration === undefined ? {} : { configuration }) });
let server: Server;
let api = "";
let token = "";
let part: Rec | null = null;

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.ADMIN_EMAIL = "admin@example.com";
    const emails = join(mkdtempSync(join(tmpdir(), "emails-")), "allowed.csv");
    writeFileSync(emails, ["email,name", "member@example.com,Member", ""].join("\n"));
    process.env.ALLOWED_EMAILS_FILE = emails;
    const session = await import("../../../../server/services/auth/session");
    token = session.createSession({ email: "member@example.com", name: "Member", role: "member", client: "extension" }).token;
    const none = (): any => ({ lean: async () => [], sort: () => none(), limit: () => none() });
    const Part = (await import("../../../../server/models/Part")).default as any;
    Part.findOne = () => ({ lean: async () => (part ? structuredClone(part) : null) });
    Part.find = () => none();
    Part.findOneAndUpdate = (_q: unknown, update: Rec) => {
        const created = !part;
        part = { ...(part ?? {}), ...update.$set };
        return { value: structuredClone(part), lastErrorObject: { updatedExisting: !created } };
    };
    ((await import("../../../../server/models/Event")).default as any).create = async (e: Rec) => e;
    ((await import("../../../../server/models/AuditEntry")).default as any).create = async (a: Rec) => a;
    ((await import("../../../../server/models/UnsignedWrite")).default as any).bulkWrite = async () => ({});
    const mongoose = await serverMongoose();
    const app = (await import("../../../../server/app")).default;
    Object.defineProperty(mongoose.connection, "readyState", { get: () => 1, configurable: true });
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    api = `http://127.0.0.1:${(server.address() as any).port}/api`;
});
afterAll(() => server?.close());
beforeEach(() => { part = null; });

const save = (body: Rec) => fetch(`${api}/db/part/id/${encodeURIComponent(ID)}`, {
    method: "POST",
    headers: { "x-client-secret": "test-client-secret", "Content-Type": "application/json", Authorization: `Bearer ${token}`, "X-Updated-By": "Dana" },
    body: JSON.stringify(body),
});

describe("part saves: onshapeID.configuration", () => {
    it("a new configured part (id ending _c + 8 hex) is saved with its configuration", async () => {
        const r = await save({ name: "Hex nut grade C M5x0.8", isStandardContent: true, onshapeID: onshapeID("MinorDiameter=0.004134 meter;Pitch=8.0E-4 meter") });
        expect(r.status).toBe(201);
        expect(part).toMatchObject({ id: ID, onshapeID: { partID: "JHD", configuration: "MinorDiameter=0.004134 meter;Pitch=8.0E-4 meter" } });
        expect((await r.json()).onshapeID.configuration).toBe("MinorDiameter=0.004134 meter;Pitch=8.0E-4 meter");
    });
    it("without one, or empty, saves as before", async () => {
        expect((await save({ name: "Nut", isStandardContent: true, onshapeID: onshapeID() })).status).toBe(201);
        expect(part!.onshapeID.configuration).toBeUndefined();
        expect((await save({ name: "Nut", onshapeID: onshapeID("") })).status).toBe(200);
        expect(part!.onshapeID.configuration).toBe("");
    });
    it.each([
        ["a number", 5],
        ["an object", { $ne: "" }],
        ["over 500 characters", "x".repeat(501)],
        ["a control character", "Size=M5\n"],
    ])("refuses a configuration that is %s (400), saving nothing", async (_, configuration) => {
        const r = await save({ name: "Nut", isStandardContent: true, onshapeID: onshapeID(configuration) });
        expect(r.status).toBe(400);
        expect(part).toBeNull();
    });
});
