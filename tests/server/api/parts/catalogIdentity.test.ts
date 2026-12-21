/**
 * A part is its catalog number (catalogNumbers.ts): saving keeps one record
 * per number. A new record or a renumbered one can't take a number another
 * part holds (409); the record that has it is saved from any Onshape key
 * (re-link, the panel's "combine"); bought parts aren't counted.
 */
import type { Server } from "node:http";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { serverMongoose } from "../../helpers/testApp";

vi.setConfig({ hookTimeout: 120_000, testTimeout: 60_000 });

const D = "0123456789abcdef01234567", W = "89abcdef0123456789abcdef", E = "fedcba9876543210fedcba98";
const keyID = (partID: string) => `${D}_w_${W}_${E}_${partID}`;
const onshapeID = (partID: string) => ({ documentID: D, wvmType: "w", wvmID: W, elementID: E, partID });
const OLD = keyID("RcID"), NEW = keyID("RbID"), OTHER = keyID("RQGD");

type Rec = Record<string, any>;
let store: Rec[] = [];
let events: Rec[] = [];
/** Set: the next write runs it, then fails like the unique catalogKey index would (every retry). */
let racingSave: (() => void) | null = null;
/** Whether the unique catalogKey index exists (it's built only after the duplicates are merged). */
let uniqueIndex = true;
let server: Server;
let api = "";
let token = "";

/** Just enough of MongoDB's matching for these queries. */
function matches(doc: Rec, query: Rec): boolean {
    return Object.entries(query).every(([field, cond]) => {
        if (field === "$or") return (cond as Rec[]).some((q) => matches(doc, q));
        const value = field.split(".").reduce((v: any, k) => v?.[k], doc);
        if (cond && typeof cond === "object" && !(cond instanceof RegExp)) {
            if ("$in" in cond) return cond.$in.some((c: unknown) => (c instanceof RegExp ? typeof value === "string" && c.test(value) : c === value));
            if ("$ne" in cond) return value !== cond.$ne;
        }
        return value === cond;
    });
}
const lean = <T>(value: T) => ({ lean: async () => structuredClone(value) });

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.ADMIN_EMAIL = "member@example.com";
    const session = await import("../../../../server/services/auth/session");
    token = session.createSession({ email: "member@example.com", name: "M", role: "admin", client: "extension" }).token;
    const Part = (await import("../../../../server/models/Part")).default as any;
    Part.findOne = (q: Rec) => lean(store.find((d) => matches(d, q)) ?? null);
    Part.find = (q: Rec) => lean(store.filter((d) => matches(d, q)));
    Part.findOneAndUpdate = async (q: Rec, update: Rec) => {
        const holder = store.find((d) => d.catalogKey && d.catalogKey === update.$set?.catalogKey && d.id !== q.id);
        if (racingSave || (uniqueIndex && holder)) {
            racingSave?.();
            racingSave = null;
            throw Object.assign(new Error("E11000"), { code: 11000, keyPattern: { catalogKey: 1 } });
        }
        let doc = store.find((d) => matches(d, q));
        const existed = !!doc;
        if (!doc) store.push((doc = { id: q.id, createdAt: new Date().toISOString() }));
        Object.assign(doc, structuredClone(update.$set ?? {}), { updatedAt: new Date().toISOString() });
        for (const k of Object.keys(update.$unset ?? {})) delete doc[k];
        for (const [k, n] of Object.entries(update.$inc ?? {})) doc[k] = (doc[k] ?? 0) + (n as number);
        return { value: structuredClone(doc), lastErrorObject: { updatedExisting: existed } };
    };
    ((await import("../../../../server/models/Event")).default as any).create = async (e: Rec) => { events.push(e); return e; };
    ((await import("../../../../server/models/AuditEntry")).default as any).create = async () => ({});
    const mongoose = await serverMongoose();
    const app = (await import("../../../../server/app")).default;
    Object.defineProperty(mongoose.connection, "readyState", { get: () => 1, configurable: true });
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    api = `http://127.0.0.1:${(server.address() as any).port}/api/db/part/id`;
});
afterAll(() => server?.close());
beforeEach(() => {
    store = [{ id: OLD, name: "Gripper plate", catalogNumber: "2714-1102", catalogKey: "2714-1102", revision: 3, geometryHash: "h1", onshapeID: onshapeID("RcID"), updatedAt: "2026-12-01" }];
    events = [];
    uniqueIndex = true;
});

const save = (id: string, body: Rec) => fetch(`${api}/${encodeURIComponent(id)}`, {
    method: "POST",
    headers: { "x-client-secret": "test-client-secret", "Content-Type": "application/json", Authorization: `Bearer ${token}` },
    body: JSON.stringify(body),
});
const record = (id: string) => store.find((d) => d.id === id);

describe("a new record", () => {
    it("with a free number is created, with its catalogKey", async () => {
        expect((await save(OTHER, { name: "Pulley", catalogNumber: " 2714-2007 ", onshapeID: onshapeID("RQGD") })).status).toBe(201);
        expect(record(OTHER)?.catalogKey).toBe("2714-2007");
    });
    it("with a number another part holds is refused, and nothing is saved", async () => {
        const r = await save(NEW, { name: "Gripper plate", catalogNumber: "2714-1102", onshapeID: onshapeID("RbID") });
        expect(r.status).toBe(409);
        const body = await r.json();
        expect(body.code).toBe("CATALOG_NUMBER_TAKEN");
        expect(body.conflictsWith).toMatchObject({ id: OLD, catalogNumber: "2714-1102" });
        expect(record(NEW)).toBeUndefined();
    });
    it("finds the holder by catalogKey only (every made part has one since the merge)", async () => {
        store[0].catalogNumber = " 2714-1102";
        expect((await save(NEW, { catalogNumber: "2714-1102" })).status).toBe(409);
        // A record without catalogKey (a database the merge script never ran on) isn't found by text.
        delete store[0].catalogKey;
        expect((await save(OTHER, { catalogNumber: "2714-1102" })).status).toBe(201);
    });
    it("may share a number with a bought part (and gets no catalogKey if bought itself)", async () => {
        store[0] = { ...store[0], isStandardContent: true, catalogKey: undefined };
        delete store[0].catalogKey;
        expect((await save(NEW, { name: "Plate", catalogNumber: "2714-1102" })).status).toBe(201);
        expect((await save(OTHER, { name: "Motor", catalogNumber: "2714-1102", partType: "purchased" })).status).toBe(201);
        expect(record(OTHER)?.catalogKey).toBeUndefined();
    });
});

describe("the record that has the number", () => {
    it("follows the part to its new Onshape ID: same id, same revision, a quiet part.relink event", async () => {
        const r = await save(OLD, { name: "Gripper plate", catalogNumber: "2714-1102", geometryHash: "h1", onshapeID: onshapeID("RbID") });
        expect(r.status).toBe(200);
        expect(record(OLD)?.onshapeID.partID).toBe("RbID");
        expect(record(OLD)?.revision).toBe(3);
        await vi.waitFor(() => expect(events.find((e) => e.kind === "part.relink")).toBeTruthy());
        expect(events.find((e) => e.kind === "part.relink")?.details).toEqual({ from: OLD, to: NEW });
        expect(store).toHaveLength(1);
    });
    it("is saved from either of two Onshape keys (combine), never refused", async () => {
        for (const partID of ["RbID", "RcID", "RbID"]) {
            expect((await save(OLD, { catalogNumber: "2714-1102", onshapeID: onshapeID(partID) })).status).toBe(200);
        }
    });
    it("with the same number spelled differently is not a renumber", async () => {
        expect((await save(OLD, { catalogNumber: " 2714-1102 " })).status).toBe(200);
    });
    it("is saved even while an old duplicate exists (before the merge, so before the unique index)", async () => {
        uniqueIndex = false;
        store.push({ id: NEW, catalogNumber: "2714-1102", catalogKey: "2714-1102", updatedAt: "2026-12-03" });
        expect((await save(OLD, { catalogNumber: "2714-1102" })).status).toBe(200);
        expect((await save(NEW, { catalogNumber: "2714-1102" })).status).toBe(200);
    });
});

describe("renumbering", () => {
    beforeEach(() => {
        store.push({ id: OTHER, name: "Pulley", catalogNumber: "2714-2007", catalogKey: "2714-2007", updatedAt: "2026-12-01" });
    });
    it("to a number another part holds is refused", async () => {
        expect((await save(OTHER, { catalogNumber: "2714-1102" })).status).toBe(409);
        expect(record(OTHER)?.catalogNumber).toBe("2714-2007");
    });
    it("to a free number moves the catalogKey", async () => {
        expect((await save(OTHER, { catalogNumber: "2714-2099" })).status).toBe(200);
        expect(record(OTHER)?.catalogKey).toBe("2714-2099");
    });
    it("to none (or a placeholder) removes the catalogKey", async () => {
        expect((await save(OTHER, { catalogNumber: "N/A" })).status).toBe(200);
        expect(record(OTHER)?.catalogKey).toBeUndefined();
    });
});

describe("the server owns catalogKey", () => {
    it("ignores one in the body", async () => {
        expect((await save(OTHER, { name: "Pulley", catalogNumber: "2714-2007", catalogKey: "2714-1102" })).status).toBe(201);
        expect(record(OTHER)?.catalogKey).toBe("2714-2007");
    });
    it("turns the unique index's duplicate error into the 409", async () => {
        // Another save takes the number between the check and the write.
        racingSave = () => store.push({ id: OTHER, name: "Pulley", catalogNumber: "2714-2007", catalogKey: "2714-2007", updatedAt: "2026-12-05" });
        const r = await save(NEW, { catalogNumber: "2714-2007" });
        expect(r.status).toBe(409);
        expect((await r.json()).conflictsWith.id).toBe(OTHER);
        expect(record(NEW)).toBeUndefined();
    });
    it("leaves catalogKey out of the audit log", async () => {
        const { diffRecords } = await import("../../../../server/services/records/audit");
        expect(diffRecords({ catalogKey: "A" }, { catalogKey: "B" })).toEqual([]);
    });
});
