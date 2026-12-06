/**
 * POST /db/part/usedIn { ids } -> { [partId]: [{ id, name, catalogNumber }] }:
 * the BOMs whose own parts list has each part, for the extension's Part
 * Studio "Publish to BOM" cards. Members only.
 */
import { mkdtempSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { serverMongoose } from "../../helpers/testApp";

// Loading the whole app can take well over the default 10 s hook limit on a busy machine.
vi.setConfig({ hookTimeout: 120_000, testTimeout: 60_000 });

type Rec = Record<string, any>;
let server: Server;
let api = "";
let memberToken = "";
let queries: Rec[] = [];

const boms: Rec[] = [
    { id: "bom-w", name: "Wrist", catalogNumber: "2714-2000", parts: [{ partID: "p1" }, { partID: "p2" }] },
    { id: "bom-g", name: "Gripper", catalogNumber: "2714-1000", parts: [{ partID: "p1" }, { partID: "p1" }] },
    { id: "bom-x", parts: [{ partID: "p3" }] },
];

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    const emails = join(mkdtempSync(join(tmpdir(), "emails-")), "allowed.csv");
    writeFileSync(emails, ["email,name", "member@example.com,Member", ""].join("\n"));
    process.env.ALLOWED_EMAILS_FILE = emails;
    const session = await import("../../../../server/services/auth/session");
    memberToken = session.createSession({ email: "member@example.com", name: "Member", role: "member", client: "extension" }).token;
    const Bom = (await import("../../../../server/models/Bom")).default as any;
    Bom.find = (filter: Rec, projection: Rec) => {
        queries.push({ filter, projection });
        const wanted: string[] = filter["parts.partID"].$in;
        const found = boms.filter((b) => b.parts.some((p: Rec) => wanted.includes(p.partID)));
        return { lean: async () => structuredClone(found) };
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

const usedIn = (body: unknown, signedIn = true) => fetch(`${api}/db/part/usedIn`, {
    method: "POST",
    headers: { "x-client-secret": "test-client-secret", "Content-Type": "application/json", ...(signedIn ? { Authorization: `Bearer ${memberToken}` } : {}) },
    body: JSON.stringify(body),
});

describe("POST /db/part/usedIn", () => {
    it("lists each part's BOMs by name, once each, with every asked ID as a key", async () => {
        queries = [];
        const r = await usedIn({ ids: ["p1", "p2", "p3", "unused", "p1"] });
        expect(r.status).toBe(200);
        expect(await r.json()).toEqual({
            p1: [{ id: "bom-g", name: "Gripper", catalogNumber: "2714-1000" }, { id: "bom-w", name: "Wrist", catalogNumber: "2714-2000" }],
            p2: [{ id: "bom-w", name: "Wrist", catalogNumber: "2714-2000" }],
            p3: [{ id: "bom-x", name: "", catalogNumber: "" }],
            unused: [],
        });
        // One query, on the parts.partID index, with the asked IDs once each.
        expect(queries).toHaveLength(1);
        expect(queries[0].filter).toEqual({ "parts.partID": { $in: ["p1", "p2", "p3", "unused"] } });
    });
    it("an empty list: {} without a query", async () => {
        queries = [];
        const r = await usedIn({ ids: [] });
        expect(await r.json()).toEqual({});
        expect(queries).toHaveLength(0);
    });
    it("keeps an ID like __proto__ a plain key", async () => {
        const body = await (await usedIn({ ids: ["__proto__", "p2"] })).json();
        expect(Object.keys(body)).toEqual(["__proto__", "p2"]);
        expect(body.__proto__).toEqual([]);
    });
    it("refuses bad ids: 400", async () => {
        for (const body of [{}, { ids: "p1" }, { ids: [1] }, { ids: [""] }, { ids: ["x".repeat(201)] }, { ids: [{ $ne: "" }] }, { ids: Array.from({ length: 501 }, (_, i) => `p${i}`) }]) {
            const r = await usedIn(body);
            expect(r.status).toBe(400);
            expect((await r.json()).fields).toEqual(["ids"]);
        }
        expect((await usedIn({ ids: Array.from({ length: 500 }, (_, i) => `p${i}`) })).status).toBe(200);
    });
    it("is for members: 401 without a session", async () => {
        const r = await usedIn({ ids: ["p1"] }, false);
        expect(r.status).toBe(401);
        expect((await r.json()).code).toBe("SIGN_IN_REQUIRED");
    });
});
