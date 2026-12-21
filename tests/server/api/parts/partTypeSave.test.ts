/**
 * #44 / security review D2: partType on part and BOM saves. Only regular /
 * standard / purchased (else 400 BAD_PART_TYPE); the resolved type is always
 * stored (sent, kept, or derived for records without one); a change needs a
 * session (403 PART_TYPE_NEEDS_SIGN_IN) and is recorded as a part.type /
 * bom.type event. A website session may not save BOMs at all; the read-only
 * batch lookups stay open to it.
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
let server: Server;
let api = "";
let websiteToken = "";
let extensionToken = "";
let part: Rec | null = null;
let bom: Rec | null = null;
let events: Rec[] = [];
let audits: Rec[] = [];

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.ADMIN_EMAIL = "admin@example.com";
    const emails = join(mkdtempSync(join(tmpdir(), "emails-")), "allowed.csv");
    writeFileSync(emails, ["email,name", "member@example.com,Member", ""].join("\n"));
    process.env.ALLOWED_EMAILS_FILE = emails;
    const session = await import("../../../../server/services/auth/session");
    websiteToken = session.createSession({ email: "member@example.com", name: "Member", role: "member", client: "website" }).token;
    extensionToken = session.createSession({ email: "member@example.com", name: "Member", role: "member", client: "extension" }).token;
    const none = (): any => ({ lean: async () => [], sort: () => none(), limit: () => none() });
    const upsert = (get: () => Rec | null, set: (r: Rec) => void) => (_q: unknown, update: Rec) => {
        const created = !get();
        set({ ...(get() ?? {}), ...update.$set });
        return { value: structuredClone(get()), lastErrorObject: { updatedExisting: !created } };
    };
    const Part = (await import("../../../../server/models/Part")).default as any;
    Part.findOne = () => ({ lean: async () => (part ? structuredClone(part) : null) });
    Part.find = (q: Rec) => ({ lean: async () => (q?.id?.$in && part && q.id.$in.includes(part.id) ? [structuredClone(part)] : []), sort: () => none(), limit: () => none() });
    Part.findOneAndUpdate = upsert(() => part, (r) => { part = r; });
    const Bom = (await import("../../../../server/models/Bom")).default as any;
    Bom.findOne = () => ({ lean: async () => (bom ? structuredClone(bom) : null) });
    Bom.find = (q: Rec) => ({ lean: async () => (q?.id?.$in && bom && q.id.$in.includes(bom.id) ? [structuredClone(bom)] : []), sort: () => none(), limit: () => none() });
    Bom.findOneAndUpdate = upsert(() => bom, (r) => { bom = r; });
    ((await import("../../../../server/models/Event")).default as any).create = async (e: Rec) => { events.push(e); return e; };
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
    part = { id: ID, name: "Kraken", catalogNumber: "WCP-0940", isStandardContent: true, markedStandard: true };
    bom = { id: ID, name: "Gearbox", parts: [], subAssemblies: [], markedStandard: true };
    events = [];
    audits = [];
});

const post = (path: string, body: Rec, as: "website" | "extension" | "unsigned") => fetch(`${api}${path}`, {
    method: "POST",
    headers: {
        "x-client-secret": "test-client-secret",
        "Content-Type": "application/json",
        ...(as === "unsigned" ? {} : { Authorization: `Bearer ${as === "website" ? websiteToken : extensionToken}` }),
        "X-Updated-By": "Dana",
    },
    body: JSON.stringify(body),
});
const savePart = (body: Rec, as: "website" | "extension" | "unsigned" = "extension") => post(`/db/part/id/${ID}`, body, as);
const saveBom = (body: Rec, as: "website" | "extension" | "unsigned" = "extension") => post(`/db/bom/id/${ID}`, body, as);

describe("partType on part saves", () => {
    it("refuses anything but the three values", async () => {
        for (const partType of ["bought", "Regular", "", null, 1, true, ["purchased"], { a: 1 }]) {
            const r = await savePart({ partType });
            expect(r.status).toBe(400);
            expect(await r.json()).toMatchObject({ code: "BAD_PART_TYPE", fields: ["partType"] });
        }
        expect(part!.partType).toBeUndefined();
    });
    it("stores the one sent, and records the change with who (the session's name), from and to", async () => {
        const r = await savePart({ partType: "purchased" });
        expect(r.status).toBe(200);
        expect(part!.partType).toBe("purchased");
        await vi.waitFor(() => expect(events.some((e) => e.kind === "part.type")).toBe(true));
        expect(events.find((e) => e.kind === "part.type")).toMatchObject({
            who: "Member", record: { kind: "part", id: ID, name: "Kraken" },
            message: "Member set Kraken to Purchased (was Regular part)", details: { from: "regular", to: "purchased" },
        });
        await vi.waitFor(() => expect(audits.length).toBeGreaterThan(0));
    });
    it("a Purchased part is exempt from catalog identity; a hand-ticked one is Regular and gets its catalogKey", async () => {
        expect((await savePart({ partType: "purchased" })).status).toBe(200);
        expect(part!.catalogKey).toBeUndefined();
        expect(part!.revision).toBeUndefined();
        part = { id: ID, name: "Kraken", catalogNumber: "WCP-0940", isStandardContent: true, markedStandard: true };
        expect((await savePart({ comments: "x" })).status).toBe(200);
        expect(part).toMatchObject({ partType: "regular", catalogKey: "WCP-0940", revision: 1 });
    });
    it("without partType: keeps the stored one, or stores the derived one (no event)", async () => {
        part = { ...part!, partType: "purchased" };
        expect((await savePart({ comments: "a" })).status).toBe(200);
        expect(part!.partType).toBe("purchased");
        part = { id: ID, name: "M5 screw", isStandardContent: true };
        expect((await savePart({ comments: "b" })).status).toBe(200);
        expect(part!.partType).toBe("standard");
        await new Promise((r) => setTimeout(r, 50));
        expect(events.filter((e) => e.kind === "part.type")).toEqual([]);
    });
    it("a new record: the type sent, or derived from its own fields", async () => {
        part = null;
        expect((await savePart({ name: "Screw", isStandardContent: true })).status).toBe(201);
        expect(part!.partType).toBe("standard");
        part = null;
        expect((await savePart({ name: "Motor", partType: "purchased" })).status).toBe(201);
        expect(part!.partType).toBe("purchased");
    });
    it("only a signed-in save may change it", async () => {
        const r = await savePart({ partType: "purchased" }, "unsigned");
        expect(r.status).toBe(403);
        expect(await r.json()).toMatchObject({ code: "PART_TYPE_NEEDS_SIGN_IN", fields: ["partType"] });
        expect(part!.partType).toBeUndefined();
        // The same type it has (derived) passes.
        expect((await savePart({ partType: "regular" }, "unsigned")).status).toBe(200);
        expect(part!.partType).toBe("regular");
    });
    it("the website can't send it (comments and price only)", async () => {
        const r = await savePart({ partType: "purchased" }, "website");
        expect(r.status).toBe(400);
        expect(await r.json()).toMatchObject({ code: "NOT_EDITABLE_ON_WEBSITE", fields: ["partType"] });
    });
});

describe("partType on BOM saves", () => {
    it("checks, stores and records it like parts", async () => {
        expect((await saveBom({ partType: "bought" })).status).toBe(400);
        expect((await saveBom({ name: "Gearbox", partType: "standard" })).status).toBe(200);
        expect(bom!.partType).toBe("standard");
        await vi.waitFor(() => expect(events.some((e) => e.kind === "bom.type")).toBe(true));
        expect(events.find((e) => e.kind === "bom.type")).toMatchObject({ details: { from: "regular", to: "standard" }, record: { kind: "bom", id: ID } });
    });
    it("a marked BOM without partType is Regular (the old tick no longer counts)", async () => {
        expect((await saveBom({ name: "Gearbox" })).status).toBe(200);
        expect(bom!.partType).toBe("regular");
    });
    it("only a signed-in save may change it", async () => {
        const r = await saveBom({ partType: "purchased" }, "unsigned");
        expect(r.status).toBe(403);
        expect(await r.json()).toMatchObject({ code: "PART_TYPE_NEEDS_SIGN_IN" });
    });
    it("a website session may not save BOMs, by id or by Onshape key", async () => {
        const byId = await saveBom({ comments: "x" }, "website");
        expect(byId.status).toBe(400);
        expect(await byId.json()).toMatchObject({ code: "NOT_EDITABLE_ON_WEBSITE", fields: ["comments"] });
        const byKey = await post(`/db/bom/d/${D}/wvmT/w/wvmI/${W}/e/${E}/b/JHD`, { name: "x" }, "website");
        expect(byKey.status).toBe(400);
        expect(await byKey.json()).toMatchObject({ code: "NOT_EDITABLE_ON_WEBSITE" });
        expect(bom!.comments).toBeUndefined();
    });
    it("the read-only batch lookups stay open to the website", async () => {
        const boms = await post("/db/bom/ids", { ids: [ID] }, "website");
        expect(boms.status).toBe(200);
        const parts = await post("/db/part/ids", { ids: [ID] }, "website");
        expect(parts.status).toBe(200);
    });
});
