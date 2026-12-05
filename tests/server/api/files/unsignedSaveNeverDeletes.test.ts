/**
 * Security review H4: a BOM save without a session must never lead to the
 * automatic deletion of the parts it drops (anyone with the public client
 * secret could save every BOM with no parts). A signed-in save keeps today's
 * behaviour: the dropped parts are handed to the after-publish cleanup.
 */
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { serverMongoose } from "../../helpers/testApp";

// Loading the whole app (mongoose, googleapis...) can take well over the
// default 10 s hook limit on a busy machine (several test runs at once).
vi.setConfig({ hookTimeout: 120_000, testTimeout: 60_000 });

const scheduled: { bomID: string; dropped: string[]; who: string }[] = [];
vi.mock("../../../../server/services/drive/driveOrganizer", async (importOriginal) => ({
    ...(await importOriginal<typeof import("../../../../server/services/drive/driveOrganizer")>()),
    scheduleOrganizeAfterSave: (bomID: string, dropped: string[] = [], who = "") => { scheduled.push({ bomID, dropped, who }); },
}));

const D = "0123456789abcdef01234567", W = "89abcdef0123456789abcdef", E = "fedcba9876543210fedcba98";
const BOM_ID = `${D}_w_${W}_${E}_BOM1`;
let server: Server;
let api = "";
let token = "";

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.ADMIN_EMAIL = "member@example.com";
    process.env.ALLOWED_EMAILS_FILES = "no-such-file.csv";
    const session = await import("../../../../server/services/auth/session");
    token = session.createSession({ email: "member@example.com", name: "M", role: "admin", client: "extension" }).token;
    const Bom = (await import("../../../../server/models/Bom")).default as any;
    const stored = { id: BOM_ID, name: "Robot", parts: [{ partID: "p1", quantity: 1 }, { partID: "p2", quantity: 2 }] };
    Bom.findOne = () => ({ lean: async () => stored });
    const none = (): any => ({ lean: async () => [], sort: () => none(), limit: () => none() });
    Bom.find = none;
    Bom.findOneAndUpdate = (_q: unknown, update: any) => ({ value: { ...stored, ...update.$set }, lastErrorObject: { updatedExisting: true } });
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

const saveWithNoParts = (headers: Record<string, string>) => fetch(`${api}/db/bom/id/${BOM_ID}`, {
    method: "POST",
    headers: { "x-client-secret": "test-client-secret", "Content-Type": "application/json", ...headers },
    body: JSON.stringify({ name: "Robot", parts: [] }),
});

describe("H4: the automatic part cleanup after a BOM save", () => {
    it("isn't given the dropped parts of an unsigned save (old extension rights, no Origin)", async () => {
        scheduled.length = 0;
        const r = await saveWithNoParts({ "X-Updated-By": "Someone" });
        expect(r.status).toBeLessThan(300);
        expect(scheduled).toHaveLength(1);
        expect(scheduled[0].dropped).toEqual([]);
    });
    it("still gets them after a signed-in save", async () => {
        scheduled.length = 0;
        const r = await saveWithNoParts({ Authorization: `Bearer ${token}` });
        expect(r.status).toBeLessThan(300);
        expect(scheduled).toHaveLength(1);
        expect(scheduled[0].dropped.sort()).toEqual(["p1", "p2"]);
    });
});
