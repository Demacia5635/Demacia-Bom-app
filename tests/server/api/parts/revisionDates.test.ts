/**
 * POST /api/db/part/revisions/dates (admin): gives made parts with a revision
 * and no revisionAt one: the latest part.revision event, else the latest audit
 * entry that changed the revision, else createdAt. A dry run unless
 * { apply: true }. The models are in-memory fakes.
 */
import { mkdtempSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { serverMongoose } from "../../helpers/testApp";

vi.setConfig({ hookTimeout: 120_000, testTimeout: 60_000 });

type Rec = Record<string, any>;
let server: Server;
let api = "";
let adminToken = "";
let memberToken = "";
let parts: Rec[] = [];
let writes: Rec[] = [];
const events: Rec[] = [
    { kind: "part.revision", at: new Date("2026-12-10T00:00:00Z"), record: { kind: "part", id: "bumped" } },
    { kind: "part.revision", at: new Date("2026-12-20T00:00:00Z"), record: { kind: "part", id: "bumped" } },
];
const audits: Rec[] = [{ collection: "part", recordId: "audited", at: new Date("2026-12-15T00:00:00Z"), changes: [{ field: "revision", before: 1, after: 2 }] }];

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.ADMIN_EMAIL = "admin@example.com";
    process.env.ADMIN_SECRET = "a".repeat(32);
    const emails = join(mkdtempSync(join(tmpdir(), "emails-")), "allowed.csv");
    writeFileSync(emails, ["email,name", "member@example.com,Member", ""].join("\n"));
    process.env.ALLOWED_EMAILS_FILE = emails;
    const session = await import("../../../../server/services/auth/session");
    adminToken = session.createSession({ email: "admin@example.com", name: "Admin", role: "admin", client: "website" }).token;
    memberToken = session.createSession({ email: "member@example.com", name: "Member", role: "member", client: "website" }).token;
    const ids = (q: Rec, path: string) => new Set<string>(q[path]?.$in ?? []);
    const Part = (await import("../../../../server/models/Part")).default as any;
    Part.find = () => ({ lean: async () => structuredClone(parts) });
    Part.bulkWrite = async (ops: Rec[]) => { writes.push(...ops); return { modifiedCount: ops.length }; };
    const Event = (await import("../../../../server/models/Event")).default as any;
    Event.find = (q: Rec) => ({ lean: async () => events.filter((e) => e.kind === q.kind && ids(q, "record.id").has(e.record.id)) });
    Event.create = async (e: Rec) => e;
    const AuditEntry = (await import("../../../../server/models/AuditEntry")).default as any;
    AuditEntry.find = (q: Rec) => ({ lean: async () => audits.filter((a) => ids(q, "recordId").has(a.recordId)) });
    AuditEntry.create = async (a: Rec) => a;
    const mongoose = await serverMongoose();
    const app = (await import("../../../../server/app")).default;
    Object.defineProperty(mongoose.connection, "readyState", { get: () => 1, configurable: true });
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    api = `http://127.0.0.1:${(server.address() as any).port}/api`;
});
afterAll(() => server?.close());
beforeEach(() => {
    const created = new Date("2026-11-01T00:00:00Z");
    parts = [
        { id: "bumped", name: "A", partType: "regular", revision: 3, createdAt: created },
        { id: "audited", name: "B", partType: "regular", revision: 2, createdAt: created },
        { id: "first", name: "C", partType: "regular", revision: 1, createdAt: created },
        { id: "raised", name: "D", partType: "regular", revision: 4, createdAt: created },
        { id: "dated", name: "E", partType: "regular", revision: 2, revisionAt: new Date("2026-12-01"), createdAt: created },
        { id: "std", name: "F", partType: "standard", createdAt: created },
        { id: "old", name: "G", partType: "regular", revision: "B", createdAt: created },
    ];
    writes = [];
});

const run = (body: unknown, headers: Rec = { Authorization: `Bearer ${adminToken}` }) => fetch(`${api}/db/part/revisions/dates`, {
    method: "POST",
    headers: { "x-client-secret": "test-client-secret", "Content-Type": "application/json", ...headers },
    body: JSON.stringify(body),
});

describe("POST /db/part/revisions/dates", () => {
    it("a dry run by default: counts by source, writes nothing", async () => {
        const r = await run({});
        expect(r.status).toBe(200);
        expect(await r.json()).toMatchObject({
            dryRun: true, total: 7, standard: 1, noRevision: 1, alreadyDated: 1, toDate: 4,
            fromEvent: 1, fromAudit: 1, fromCreatedAt: 2, noDate: 0, raisedFromCreatedAt: 1,
            samples: { fromCreatedAt: [{ id: "first", name: "C", revision: 1 }, { id: "raised", name: "D", revision: 4 }] },
        });
        expect(writes).toEqual([]);
    });
    it("{ apply: true } dates each part from its best source, only where it still has none, without touching updatedAt", async () => {
        const r = await run({ apply: true });
        expect(r.status).toBe(200);
        expect(await r.json()).toMatchObject({ dryRun: false, toDate: 4, updated: 4 });
        const at = Object.fromEntries(writes.map((w) => [w.updateOne.filter.id, w.updateOne.update.$set.revisionAt.toISOString()]));
        expect(at).toEqual({
            bumped: "2026-12-20T00:00:00.000Z",
            audited: "2026-12-15T00:00:00.000Z",
            first: "2026-11-01T00:00:00.000Z",
            raised: "2026-11-01T00:00:00.000Z",
        });
        for (const w of writes) {
            expect(w.updateOne.filter.revisionAt).toEqual({ $exists: false });
            expect(w.updateOne.timestamps).toBe(false);
        }
    });
    it("admin only: a member gets 403, the admin secret works", async () => {
        expect((await run({}, { Authorization: `Bearer ${memberToken}` })).status).toBe(403);
        expect((await run({}, { "x-admin-secret": "a".repeat(32) })).status).toBe(200);
    });
});
