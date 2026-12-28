/**
 * #40 / security review D2: G-code and pictures on work-order lines, part
 * drawings, and their states.
 * - Uploads: a full sign-in (name-pending: 401 NAME_REQUIRED), only
 *   application/octet-stream, the type from the bytes, 20 MB at most, only a
 *   made part that's a line of that (not deleted) work order, nothing in
 *   Drive unless every check passed. Revision / hash / state come from the
 *   server, never the request; the Drive name is built by the server.
 * - Downloads: our route only, with the safe headers.
 * - States: a part change marks files "pending" (never old/obsolete by
 *   itself); Publish BOM decides (extension session only); a replace picks
 *   old or obsolete; decided files move into "archive" with their new name.
 * - Drawings: extension only, PDF, the Onshape link built from the part's
 *   stored document, an unchanged microversion saves nothing.
 */
import { mkdtempSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { serverMongoose } from "../../helpers/testApp";

vi.setConfig({ hookTimeout: 120_000, testTimeout: 60_000 });

type Rec = Record<string, any>;
const H = (c: string) => c.repeat(24);
const PART = `${H("a")}_w_${H("b")}_${H("c")}_JHD`;
const OTHER_PART = `${H("a")}_w_${H("b")}_${H("c")}_JKD`;
const BOUGHT = `${H("a")}_w_${H("b")}_${H("c")}_JMD`;
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
const GCODE = Buffer.from("%\nO1000 (plate)\nG21 G90\nM30\n%\n");
const PDF = Buffer.from("%PDF-1.7\n1 0 obj\n");

let server: Server;
let api = "";
const tokens: Record<string, string> = {};
let orders: Rec[] = [];
let parts: Rec[] = [];
let boms: Rec[] = [];
let files: Rec[] = [];
let driveFiles: Map<string, { name: string; parents: string[]; data: Buffer; mimeType: string; trashed?: boolean; expired?: boolean }>;
let driveDown = false;
let trashedFolders = new Set<string>();
let driveCalls: string[] = [];
let events: Rec[] = [];
let audits: Rec[] = [];
let previews: typeof import("../../../../server/services/productionFiles/preview/drawingPreviews");
const noPreview = async () => ({ ok: false as const, reason: "test: no renderer" });
const PREVIEW_PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 7)]);
const withPreview = async () => ({ ok: true as const, png: PREVIEW_PNG });
let resetTrashRetries: () => void = () => {};
let ageFolderCache: () => void = () => {};

const clone = <T>(v: T): T => structuredClone(v);
function matches(doc: Rec, filter: Rec): boolean {
    return Object.entries(filter).every(([k, want]) => {
        const have = k.includes(".") ? k.split(".").reduce<any>((v, p) => (Array.isArray(v) ? v.map((x) => x?.[p]) : v?.[p]), doc) : doc[k];
        if (want && typeof want === "object" && !Array.isArray(want)) {
            if ("$exists" in want) return (have !== undefined) === want.$exists;
            if ("$ne" in want) return have !== want.$ne;
            if ("$nin" in want) return !want.$nin.includes(have);
            if ("$in" in want) return Array.isArray(have) ? have.some((h) => want.$in.includes(h)) : want.$in.includes(have);
        }
        return Array.isArray(have) ? have.includes(want) : have === want;
    });
}
const query = (result: () => any): any => ({
    lean: async () => clone(result()), sort: () => query(result), limit: () => query(result),
    then: (ok: any, bad: any) => Promise.resolve(clone(result())).then(ok, bad),
});
const first = (list: Rec[], filter: Rec) => list.find((d) => matches(d, filter)) ?? null;

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.ADMIN_EMAIL = "admin@example.com";
    process.env.ADMIN_SECRET = "a".repeat(32);
    process.env.TEAM_SHARED_EMAIL = "team@example.com";
    process.env.GOOGLE_DRIVE_CNC_FOLDER_ID = "cncRoot00000001";
    process.env.GOOGLE_DRIVE_DRAWINGS_FOLDER_ID = "drawRoot0000001";
    const emails = join(mkdtempSync(join(tmpdir(), "emails-")), "allowed.csv");
    writeFileSync(emails, ["email,name", "member@example.com,Dana Bar", "worker@example.com,Noa Levi", "team@example.com,Team", ""].join("\n"));
    process.env.ALLOWED_EMAILS_FILE = emails;
    const session = await import("../../../../server/services/auth/session");
    tokens.website = session.createSession({ email: "member@example.com", name: "Dana Bar", role: "member", client: "website" }).token;
    tokens.extension = session.createSession({ email: "member@example.com", name: "Dana Bar", role: "member", client: "extension" }).token;
    // The Process tests' own member: the file's other tests use up Dana's 60 uploads an hour.
    tokens.worker = session.createSession({ email: "worker@example.com", name: "Noa Levi", role: "member", client: "website" }).token;
    tokens.admin = session.createSession({ email: "admin@example.com", name: "Admin", role: "admin", client: "website" }).token;
    const shared = await import("../../../../server/services/auth/sharedAccount");
    tokens.pending = shared.createPending({ sub: "google-sub", client: "website" }).token;

    const WorkOrder = (await import("../../../../server/models/WorkOrder")).default as any;
    WorkOrder.findOne = (f: Rec) => query(() => first(orders, f));
    WorkOrder.find = (f: Rec = {}) => query(() => orders.filter((o) => matches(o, f)));
    const Part = (await import("../../../../server/models/Part")).default as any;
    Part.findOne = (f: Rec) => query(() => first(parts, f));
    Part.find = (f: Rec = {}) => query(() => parts.filter((p) => matches(p, f)));
    const Bom = (await import("../../../../server/models/Bom")).default as any;
    Bom.find = (f: Rec = {}) => query(() => boms.filter((b) => matches(b, f)));
    Bom.findOne = (f: Rec) => query(() => first(boms, f));
    Bom.exists = async (f: Rec) => (first(boms, f) ? { _id: "x" } : null);
    const ProductionFile = (await import("../../../../server/models/ProductionFile")).default as any;
    const apply = (doc: Rec, update: Rec) => {
        Object.assign(doc, clone(update.$set ?? {}));
        for (const k of Object.keys(update.$unset ?? {})) delete doc[k];
    };
    ProductionFile.find = (f: Rec = {}) => query(() => files.filter((d) => matches(d, f)));
    ProductionFile.findOne = (f: Rec) => query(() => first(files, f));
    ProductionFile.findById = (id: string) => query(() => first(files, { _id: id }));
    ProductionFile.countDocuments = async (f: Rec) => files.filter((d) => matches(d, f)).length;
    ProductionFile.exists = async (f: Rec) => (first(files, f) ? { _id: first(files, f)!._id } : null);
    ProductionFile.create = async (doc: Rec) => {
        const saved = { ...clone(doc), createdAt: new Date(), updatedAt: new Date() };
        files.push(saved);
        return { toObject: () => clone(saved) };
    };
    ProductionFile.updateOne = async (f: Rec, update: Rec) => {
        const doc = first(files, f);
        if (doc) apply(doc, update);
        return { modifiedCount: doc ? 1 : 0 };
    };
    ProductionFile.deleteOne = async (f: Rec) => {
        const before = files.length;
        files = files.filter((d) => !matches(d, f));
        return { deletedCount: before - files.length };
    };
    ProductionFile.findOneAndUpdate = (f: Rec, update: Rec) => query(() => {
        const doc = first(files, f);
        if (doc) apply(doc, update);
        return doc;
    });
    const { drive } = await import("../../../../server/services/drive/driveClient");
    let n = 0;
    Object.assign(drive, {
        folderNow: async (name: string, parent: string) => {
            driveCalls.push(`folder ${parent}/${name}`);
            let id = `fold_${parent}_${name}`.replace(/[^\w]/g, "_");
            while (trashedFolders.has(id)) id += "_new";
            return id;
        },
        uploadFile: async ({ buffer, fileName, mimeType, folderId }: Rec) => {
            const id = `drv${String(++n).padStart(12, "0")}`;
            driveFiles.set(id, { name: fileName, parents: [folderId], data: Buffer.from(buffer), mimeType });
            driveCalls.push(`upload ${fileName}`);
            return { id, name: fileName, mimeType };
        },
        fileLocation: async (id: string) => {
            if (id.startsWith("fold_")) return { name: id, parents: [], trashed: trashedFolders.has(id), isFolder: true };
            const f = driveFiles.get(id);
            return f ? { name: f.name, parents: [...f.parents], trashed: !!f.trashed, isFolder: false } : null;
        },
        updateFileNow: async (id: string, change: Rec) => {
            const f = driveFiles.get(id)!;
            if (change.name !== undefined) f.name = change.name;
            if (change.toFolderId) f.parents = [change.toFolderId];
            driveCalls.push(`update ${id} ${JSON.stringify(change)}`);
        },
        trashNow: async (id: string) => {
            if (driveDown) throw Object.assign(new Error("Drive is down"), { code: 500 });
            const f = driveFiles.get(id);
            if (f) f.trashed = true;
            driveCalls.push(`trash ${id}`);
        },
        getFileContent: async (id: string) => ({ data: driveFiles.get(id)!.data, mimeType: "application/octet-stream" }),
    });
    ((await import("../../../../server/models/Event")).default as any).create = async (e: Rec) => { events.push(e); return e; };
    ((await import("../../../../server/models/AuditEntry")).default as any).create = async (a: Rec) => { audits.push(a); return a; };
    ((await import("../../../../server/models/UnsignedWrite")).default as any).bulkWrite = async () => ({});
    ({ resetTrashRetries, ageFolderCache } = await import("../../../../server/services/productionFiles/productionFiles"));
    previews = await import("../../../../server/services/productionFiles/preview/drawingPreviews");
    const mongoose = await serverMongoose();
    const app = (await import("../../../../server/app")).default;
    Object.defineProperty(mongoose.connection, "readyState", { get: () => 1, configurable: true });
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    api = `http://127.0.0.1:${(server.address() as any).port}/api`;
});
afterAll(() => server?.close());
beforeEach(() => {
    parts = [
        { id: PART, name: "Plate", catalogNumber: "2714-1102", revision: 3, geometryHash: "hash-3", partType: "regular", onshapeID: { documentID: H("a"), wvmType: "w", wvmID: H("b"), elementID: H("c"), partID: "JHD" } },
        { id: OTHER_PART, name: "Other", catalogNumber: "2714-9999", revision: 1, partType: "regular" },
        { id: BOUGHT, name: "Bearing", catalogNumber: "", partType: "purchased" },
    ];
    boms = [{ id: "bom-1", name: "Intake", catalogNumber: "2714-1000", parts: [{ partID: PART, quantity: 2 }, { partID: BOUGHT, quantity: 1 }], subAssemblies: [], createdAt: new Date("2026-01-01") }];
    orders = [
        { id: "wo-1", name: "Intake build", bomID: "bom-1", parts: [{ partID: PART }] },
        { id: "wo-gone", name: "Deleted", bomID: "bom-1", parts: [{ partID: PART }], deletion: { state: "deleted" } },
    ];
    files = [];
    driveFiles = new Map();
    driveDown = false;
    trashedFolders = new Set();
    resetTrashRetries();
    driveCalls = [];
    events = [];
    audits = [];
    // No real renderer here (previewRender.test.ts runs it): previews fail quietly unless a test says otherwise.
    previews.setPreviewRendererForTests(noPreview);
});

const headersFor = (as: string, extra: Rec = {}) => ({
    "x-client-secret": "test-client-secret",
    ...(as === "none" ? {} : { Authorization: `Bearer ${tokens[as]}` }),
    ...extra,
});
const upload = (query: Rec, body: Buffer, as = "website", type = "application/octet-stream", wo = "wo-1") =>
    fetch(`${api}/db/workOrder/id/${wo}/files?${new URLSearchParams({ partID: PART, kind: "gcode", label: "plate op1.nc", ...query })}`, {
        method: "POST", headers: headersFor(as, { "Content-Type": type }), body: new Uint8Array(body),
    });
const post = (path: string, body: Rec, as = "extension") => fetch(`${api}${path}`, {
    method: "POST", headers: headersFor(as, { "Content-Type": "application/json" }), body: JSON.stringify(body),
});
const get = (path: string, as = "website") => fetch(`${api}${path}`, { headers: headersFor(as) });
const drawing = (query: Rec, body: Buffer = PDF, as = "extension") =>
    fetch(`${api}/db/part/drawing?${new URLSearchParams({ partID: PART, eid: H("d"), mv: H("e"), tabName: "Plate drawing", ...query })}`, {
        method: "POST", headers: headersFor(as, { "Content-Type": "application/octet-stream" }), body: new Uint8Array(body),
    });
const settle = () => new Promise((r) => setTimeout(r, 30));

describe("uploading G-code and pictures", () => {
    it("saves the file: server-built name in the part's assembly folder, revision and hash from the stored part", async () => {
        const r = await upload({ revision: "99", geometryHash: "evil", state: "obsolete", name: "../../x.exe" } as Rec, GCODE);
        expect(r.status).toBe(201);
        const body = await r.json();
        expect(body).toMatchObject({ kind: "gcode", partID: PART, workOrderID: "wo-1", label: "plate op1.nc", name: "2714-1102-gcode v3 Up to date.nc", mimeType: "text/plain", revision: 3, seq: 1, state: "current", uploadedBy: "Dana Bar" });
        expect(body.driveFileId).toBeUndefined();
        expect(files[0]).toMatchObject({ revision: 3, geometryHash: "hash-3", state: "current" });
        expect(driveCalls).toContain("folder cncRoot00000001/2714-1000");
        expect([...driveFiles.values()][0]).toMatchObject({ name: "2714-1102-gcode v3 Up to date.nc", mimeType: "text/plain" });
        await vi.waitFor(() => expect(events.some((e) => e.kind === "workOrder.file")).toBe(true));
        await vi.waitFor(() => expect(audits.some((a) => a.collection === "productionFile")).toBe(true));
        const second = await (await upload({ kind: "picture", label: "photo.png" }, PNG)).json();
        expect(second).toMatchObject({ kind: "picture", mimeType: "image/png", name: "2714-1102-picture v3 Up to date.png", seq: 1 });
        // The part's picture sits next to its G-code, in the CNC root's assembly folder.
        const [gcodeFile, pictureFile] = [...driveFiles.values()];
        expect(pictureFile.parents).toEqual(gcodeFile.parents);
        expect(pictureFile.parents).toEqual(["fold_cncRoot00000001_2714_1000"]);
    });
    it("refuses a wrong type by its bytes, with nothing in Drive", async () => {
        const fake = await upload({ kind: "picture", label: "x.png" }, Buffer.from("not really a png"));
        expect(fake.status).toBe(400);
        expect(await fake.json()).toMatchObject({ code: "BAD_FILE_TYPE" });
        for (const body of ["<html><script>alert(1)</script></html>", '<svg xmlns="http://www.w3.org/2000/svg"/>']) {
            const r = await upload({ label: "x.nc" }, Buffer.from(body));
            expect(r.status).toBe(400);
        }
        expect(driveFiles.size).toBe(0);
        expect(files).toEqual([]);
    });
    it("over 20 MB: 413, nothing in Drive", async () => {
        const r = await upload({}, Buffer.alloc(20 * 1024 * 1024 + 1, 0x47));
        expect(r.status).toBe(413);
        expect(driveFiles.size).toBe(0);
    });
    it("only application/octet-stream", async () => {
        expect((await upload({}, GCODE, "website", "text/html")).status).toBe(415);
        expect((await upload({}, GCODE, "website", "application/json")).status).not.toBe(201);
        expect(driveFiles.size).toBe(0);
    });
    it("a full sign-in only: name-pending 401 NAME_REQUIRED, none 401", async () => {
        const pending = await upload({}, GCODE, "pending");
        expect(pending.status).toBe(401);
        expect(await pending.json()).toMatchObject({ code: "NAME_REQUIRED" });
        expect((await upload({}, GCODE, "none")).status).toBe(401);
        expect(driveFiles.size).toBe(0);
    });
    it("only a made part that's a line of that work order", async () => {
        const other = await upload({ partID: OTHER_PART }, GCODE);
        expect(other.status).toBe(400);
        expect(await other.json()).toMatchObject({ code: "PART_NOT_IN_WORK_ORDER" });
        const bought = await upload({ partID: BOUGHT }, GCODE);
        expect(await bought.json()).toMatchObject({ code: "NOT_A_MADE_PART" });
        expect((await upload({ partID: "bad id!" }, GCODE)).status).toBe(400);
        expect((await upload({ kind: "exe" }, GCODE)).status).toBe(400);
        expect((await upload({}, GCODE, "website", "application/octet-stream", "wo-gone")).status).toBe(409);
        expect((await upload({}, GCODE, "website", "application/octet-stream", "wo-none")).status).toBe(404);
        expect(driveFiles.size).toBe(0);
    });
    it("caps files per line at 20", async () => {
        for (let i = 0; i < 20; i++) files.push({ _id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, workOrderID: "wo-1", partID: PART, kind: "gcode", state: "current" });
        const r = await upload({}, GCODE);
        expect(r.status).toBe(409);
        expect(await r.json()).toMatchObject({ code: "TOO_MANY_FILES" });
    });
    it("replace: old moves into archive; obsolete goes to Drive's trash, its record kept as removed", async () => {
        const a = await (await upload({}, GCODE)).json();
        const missing = await upload({ replaces: "00000000-0000-4000-8000-000000000000" }, GCODE);
        expect(missing.status).toBe(404);
        const b = await (await upload({ replaces: a.id }, GCODE)).json();
        expect(b.name).toBe("2714-1102-gcode v3 Up to date (2).nc");
        expect(b.seq).toBe(2);
        await settle();
        expect(files.find((f) => f._id === a.id)).toMatchObject({ state: "old", replacedBy: b.id, decidedBy: "Dana Bar" });
        const moved = driveFiles.get(files.find((f) => f._id === a.id)!.driveFileId)!;
        expect(moved).toMatchObject({ name: "2714-1102-gcode v3 Old.nc", parents: ["fold_fold_cncRoot00000001_2714_1000_archive"] });
        const c = await (await upload({ replaces: b.id, replacedAs: "obsolete" }, GCODE)).json();
        await settle();
        const gone = files.find((f) => f._id === b.id)!;
        expect(gone).toMatchObject({ state: "obsolete", decidedBy: "Dana Bar", trashedBy: "Dana Bar" });
        expect(gone.trashedAt).toBeInstanceOf(Date);
        expect(gone.trashPending).toBeUndefined();
        expect(driveFiles.get(gone.driveFileId)!.trashed).toBe(true);
        await vi.waitFor(() => expect(events.find((e) => e.kind === "productionFile.trash")).toMatchObject({ details: { fileId: b.id, label: "plate op1.nc", partID: PART, workOrderID: "wo-1" } }));
        expect(audits.some((a) => a.recordId === b.id && a.changes?.[0]?.field === "trash")).toBe(true);
        // An old file can't be replaced (so not trashed that way).
        expect((await upload({ replaces: a.id, replacedAs: "obsolete" }, GCODE)).status).toBe(404);
        expect(c.state).toBe("current");
        // Obsolete means gone (the user's rule): not listed; the record stays.
        const listed = (await (await get("/db/workOrder/id/wo-1/files")).json()).files;
        expect(listed.map((f: Rec) => f.id)).toEqual([a.id, c.id]);
        // seq keeps counting the obsolete one, so its Drive name is never taken again.
        expect(c.seq).toBe(3);
        expect(c.name).toBe("2714-1102-gcode v3 Up to date (3).nc");
        const download = await get(`/db/workOrder/files/${b.id}/content`);
        expect(download.status).toBe(404);
        expect(await download.json()).toMatchObject({ code: "FILE_REMOVED" });
        expect((await upload({ replacedAs: "current" }, GCODE)).status).toBe(400);
    });
});

describe("listing and downloading", () => {
    it("lists the work order's files and its parts' drawings, no Drive ids", async () => {
        await upload({}, GCODE);
        files.push({ _id: "11111111-1111-4111-8111-111111111111", workOrderID: "wo-2", partID: PART, kind: "gcode", state: "current", driveFileId: "x", folderId: "y", revision: 3, geometryHash: "hash-3" });
        const r = await get("/db/workOrder/id/wo-1/files");
        expect(r.status).toBe(200);
        const body = await r.json();
        expect(body.files).toHaveLength(1);
        expect(JSON.stringify(body)).not.toContain("drv0");
        expect((await get("/db/workOrder/id/wo-gone/files")).status).toBe(404);
        expect((await get("/db/workOrder/id/wo-1/files", "none")).status).toBe(401);
    });
    it("downloads with safe headers: G-code as text/plain attachment, pictures inline", async () => {
        const g = await (await upload({}, GCODE)).json();
        const r = await get(`/db/workOrder/files/${g.id}/content`);
        expect(r.status).toBe(200);
        expect(r.headers.get("content-type")).toBe("text/plain; charset=utf-8");
        expect(r.headers.get("x-content-type-options")).toBe("nosniff");
        expect(r.headers.get("content-security-policy")).toBe("sandbox; default-src 'none'");
        expect(r.headers.get("cache-control")).toBe("private, no-cache");
        expect(r.headers.get("etag")).toBeTruthy();
        expect(r.headers.get("content-disposition")).toMatch(/^attachment; filename="2714-1102-gcode v3 Up to date\.nc"/);
        expect(Buffer.from(await r.arrayBuffer()).equals(GCODE)).toBe(true);
        const p = await (await upload({ kind: "picture" }, PNG)).json();
        const pic = await get(`/db/workOrder/files/${p.id}/content`);
        expect(pic.headers.get("content-type")).toBe("image/png");
        expect(pic.headers.get("content-disposition")).toMatch(/^inline;/);
        expect((await get("/db/workOrder/files/not-a-uuid/content")).status).toBe(400);
        expect((await get("/db/workOrder/files/00000000-0000-4000-8000-000000000000/content")).status).toBe(404);
        expect((await get(`/db/workOrder/files/${g.id}/content`, "none")).status).toBe(401);
        files.find((f) => f._id === g.id)!.workOrderID = "wo-gone";
        expect((await get(`/db/workOrder/files/${g.id}/content`)).status).toBe(404);
    });
});

describe("states: pending, then Publish BOM decides", () => {
    it("a changed part makes its current files pending (never old/obsolete by itself)", async () => {
        const g = await (await upload({}, GCODE)).json();
        parts[0].geometryHash = "hash-4";
        parts[0].revision = 4;
        const r = await post("/db/part/files/pending", { partIDs: [PART, OTHER_PART] });
        expect(r.status).toBe(200);
        expect(await r.json()).toEqual([expect.objectContaining({ partID: PART, name: "Plate", catalogNumber: "2714-1102", files: [expect.objectContaining({ id: g.id, state: "pending", pendingReason: "geometry" })] })]);
        // Renamed in Drive (it stays in its folder), and the list and download say so at once.
        await settle();
        expect(driveFiles.get(files[0].driveFileId)).toMatchObject({ name: "2714-1102-gcode v3 Needs a decision.nc", parents: ["fold_cncRoot00000001_2714_1000"] });
        const list = await (await get("/db/workOrder/id/wo-1/files")).json();
        expect(list.files[0].name).toBe("2714-1102-gcode v3 Needs a decision.nc");
        const download = await get(`/db/workOrder/files/${g.id}/content`);
        expect(download.headers.get("content-disposition")).toMatch(/filename="2714-1102-gcode v3 Needs a decision\.nc"/);
    });
    it("leaving the work order's BOM makes them pending too", async () => {
        await upload({}, GCODE);
        boms[0].parts = [{ partID: BOUGHT, quantity: 1 }];
        const list = await (await post("/db/part/files/pending", { partIDs: [PART] })).json();
        expect(list[0].files[0]).toMatchObject({ state: "pending", pendingReason: "leftBom" });
    });
    it("decisions: extension only, a checked enum, only pending files, audited; obsolete goes to Drive's trash", async () => {
        const g = await (await upload({}, GCODE)).json();
        expect((await post("/db/part/files/states", { states: { [PART]: "obsolete" } }, "website")).status).toBe(403);
        expect((await post("/db/part/files/states", { states: { [PART]: "upToDate" } })).status).toBe(400);
        expect((await post("/db/part/files/states", { states: {} })).status).toBe(400);
        // Not pending: the whole request is refused, nothing changes.
        const none = await post("/db/part/files/states", { states: { [PART]: "obsolete" } });
        expect(none.status).toBe(400);
        expect(await none.json()).toMatchObject({ code: "NOTHING_PENDING", partIDs: [PART] });
        expect(files[0].state).toBe("current");
        parts[0].geometryHash = "hash-4";
        parts[0].revision = 4;
        await post("/db/part/files/pending", { partIDs: [PART] });
        const r = await post("/db/part/files/states", { states: { [PART]: "obsolete" } });
        expect(r.status).toBe(200);
        expect((await r.json()).files[PART][0]).toMatchObject({ id: g.id, state: "obsolete", decidedBy: "Dana Bar" });
        await settle();
        expect(driveFiles.get(files[0].driveFileId)!.trashed).toBe(true);
        expect(files[0]).toMatchObject({ trashedBy: "Dana Bar" });
        await vi.waitFor(() => expect(events.some((e) => e.kind === "productionFile.trash" && e.details.why === "Obsolete chosen in Publish BOM")).toBe(true));
        expect(events.find((e) => e.kind === "part.filesDecided")!.details).toMatchObject({ partID: PART, from: "pending", to: "obsolete", labels: ["plate op1.nc"] });
        await vi.waitFor(() => expect(events.some((e) => e.kind === "part.filesDecided")).toBe(true));
    });
    it("one bad key refuses everything; with bomID, only that BOM's files count", async () => {
        await upload({}, GCODE);
        parts[0].revision = 4;
        await post("/db/part/files/pending", { partIDs: [PART] });
        const mixed = await post("/db/part/files/states", { states: { [PART]: "old", [OTHER_PART]: "old" } });
        expect(mixed.status).toBe(400);
        expect(await mixed.json()).toMatchObject({ partIDs: [OTHER_PART] });
        expect(files[0].state).toBe("pending");
        const elsewhere = await post("/db/part/files/states", { states: { [PART]: "old" }, bomID: "bom-other" });
        expect(elsewhere.status).toBe(400);
        expect(files[0].state).toBe("pending");
        expect((await post("/db/part/files/states", { states: { [PART]: "old" }, bomID: 5 })).status).toBe(400);
        const ok = await post("/db/part/files/states", { states: { [PART]: "old" }, bomID: "bom-1" });
        expect(ok.status).toBe(200);
        expect(files[0].state).toBe("old");
    });
    it("bomID scopes the pending list and the decision to that BOM's work orders", async () => {
        boms.push({ id: "bom-2", name: "Shooter", catalogNumber: "2714-2000", parts: [{ partID: PART, quantity: 1 }], subAssemblies: [], createdAt: new Date("2026-02-01") });
        orders.push({ id: "wo-2", name: "Shooter build", bomID: "bom-2", parts: [{ partID: PART }] });
        const mine = await (await upload({}, GCODE)).json();
        const theirs = await (await upload({}, GCODE, "website", "application/octet-stream", "wo-2")).json();
        parts[0].revision = 4;
        const all = await (await post("/db/part/files/pending", { partIDs: [PART] })).json();
        expect(all[0].files.map((f: Rec) => f.id).sort()).toEqual([mine.id, theirs.id].sort());
        const scoped = await (await post("/db/part/files/pending", { partIDs: [PART], bomID: "bom-1" })).json();
        expect(scoped[0].files.map((f: Rec) => f.id)).toEqual([mine.id]);
        expect(await (await post("/db/part/files/pending", { partIDs: [PART], bomID: "bom-none" })).json()).toEqual([]);
        expect((await post("/db/part/files/pending", { partIDs: [PART], bomID: ["x"] })).status).toBe(400);
        await post("/db/part/files/states", { states: { [PART]: "old" }, bomID: "bom-1" });
        expect(files.find((f) => f._id === mine.id)?.state).toBe("old");
        expect(files.find((f) => f._id === theirs.id)?.state).toBe("pending");
    });
    it("a file in the trash is never listed or decided as pending, even if a record says so", async () => {
        files.push({ _id: "22222222-2222-4222-8222-222222222222", workOrderID: "wo-1", partID: PART, kind: "gcode", state: "pending", trashedAt: new Date(), label: "odd.nc" });
        expect(await (await post("/db/part/files/pending", { partIDs: [PART] })).json()).toEqual([]);
        expect((await post("/db/part/files/states", { states: { [PART]: "current" } })).status).toBe(400);
        expect(files[0].state).toBe("pending");
    });
    it("deciding 'current' takes the part as it is now, so it isn't flagged again", async () => {
        await upload({}, GCODE);
        parts[0].revision = 4;
        parts[0].geometryHash = "hash-4";
        await post("/db/part/files/pending", { partIDs: [PART] });
        await post("/db/part/files/states", { states: { [PART]: "current" } });
        expect(files[0]).toMatchObject({ state: "current", revision: 4, geometryHash: "hash-4" });
        expect(await (await post("/db/part/files/pending", { partIDs: [PART] })).json()).toEqual([]);
        await settle();
        expect(driveFiles.get(files[0].driveFileId)!.name).toBe("2714-1102-gcode v4 Up to date.nc");
    });
});

describe("drawings", () => {
    it("extension only; a PDF; the link from the part's stored document; unchanged microversion saves nothing", async () => {
        expect((await drawing({}, PDF, "website")).status).toBe(403);
        expect((await drawing({}, PNG)).status).toBe(400);
        expect((await drawing({ eid: "nope" })).status).toBe(400);
        const r = await drawing({});
        expect(r.status).toBe(201);
        expect(await r.json()).toMatchObject({
            kind: "drawing", partID: PART, label: "Plate drawing", name: "2714-1102-drawing v3 Up to date.pdf", mimeType: "application/pdf",
            onshapeURL: `https://cad.onshape.com/documents/${H("a")}/w/${H("b")}/e/${H("d")}`,
        });
        // The Drawings root, with the same assembly tree; nothing under the CNC root.
        expect(driveCalls).toContain("folder drawRoot0000001/2714-1000");
        expect([...driveFiles.values()].at(-1)!.parents).toEqual(["fold_drawRoot0000001_2714_1000"]);
        expect(await (await post("/db/part/drawings/exports", { partIDs: [PART, OTHER_PART] })).json()).toEqual({ [PART]: H("e") });
        const same = await drawing({});
        expect(await same.json()).toEqual({ unchanged: true });
        expect(driveFiles.size).toBe(1);
        const newer = await drawing({ mv: H("f") });
        expect(newer.status).toBe(201);
        await settle();
        // Never old/obsolete by itself: the earlier drawing waits for Publish BOM.
        expect(files[0]).toMatchObject({ state: "pending", pendingReason: "newDrawing" });
        expect(files[1]).toMatchObject({ state: "current" });
        expect(await (await post("/db/part/drawings/exports", { partIDs: [PART] })).json()).toEqual({ [PART]: H("f") });
    });
    it("shows on every work order that has the part", async () => {
        await drawing({});
        const body = await (await get("/db/workOrder/id/wo-1/files")).json();
        expect(body.drawings).toHaveLength(1);
    });
});

describe("drawings uploaded by hand (until the extension saves them)", () => {
    it("any signed-in member, a PDF, stored on the part (not the work order), no Onshape link", async () => {
        expect((await upload({ kind: "drawing", label: "plate.pdf" }, PNG)).status).toBe(400);
        expect((await upload({ kind: "drawing" }, PDF, "pending")).status).toBe(401);
        expect((await upload({ kind: "drawing", partID: BOUGHT }, PDF)).status).toBe(400);
        expect((await upload({ kind: "drawing", partID: OTHER_PART }, PDF)).status).toBe(400);
        const r = await upload({ kind: "drawing", label: "plate.pdf", eid: H("d"), mv: H("e") } as Rec, PDF);
        expect(r.status).toBe(201);
        const body = await r.json();
        expect(body).toMatchObject({ kind: "drawing", partID: PART, name: "2714-1102-drawing v3 Up to date.pdf", mimeType: "application/pdf", revision: 3, uploadedBy: "Dana Bar" });
        expect(body.workOrderID).toBeUndefined();
        expect(body.onshapeURL).toBeUndefined();
        expect(files[0].onshape).toBeUndefined();
        await vi.waitFor(() => expect(events.some((e) => e.kind === "part.drawing" && e.details.byHand)).toBe(true));
        // Shows on the work order as a drawing; the extension sees no export yet.
        const list = await (await get("/db/workOrder/id/wo-1/files")).json();
        expect(list).toMatchObject({ files: [], drawings: [expect.objectContaining({ id: body.id })] });
        expect(await (await post("/db/part/drawings/exports", { partIDs: [PART] })).json()).toEqual({});
        const pdf = await get(`/db/workOrder/files/${body.id}/content`);
        expect(pdf.headers.get("content-type")).toBe("application/pdf");
        expect(pdf.headers.get("content-disposition")).toMatch(/^attachment;/);
        expect(pdf.headers.get("x-content-type-options")).toBe("nosniff");
        expect(pdf.headers.get("content-security-policy")).toBe("sandbox; default-src 'none'");
    });
    it("replaces count the part's drawings; the cap is per part", async () => {
        const a = await (await upload({ kind: "drawing" }, PDF)).json();
        orders.push({ id: "wo-3", name: "Other build", bomID: "bom-1", parts: [{ partID: PART }] });
        const b = await upload({ kind: "drawing", replaces: a.id }, PDF, "website", "application/octet-stream", "wo-3");
        expect(b.status).toBe(201);
        await settle();
        expect(files.find((f) => f._id === a.id)).toMatchObject({ state: "old" });
        const g = await (await upload({}, GCODE)).json();
        expect((await upload({ kind: "drawing", replaces: g.id }, PDF)).status).toBe(404);
        for (let i = 0; i < 19; i++) files.push({ _id: `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`, partID: PART, kind: "drawing", state: "current" });
        const over = await upload({ kind: "drawing" }, PDF);
        expect(over.status).toBe(409);
        expect(await over.json()).toMatchObject({ code: "TOO_MANY_FILES" });
    });
    it("an export after a hand upload is a new file; the hand one waits as pending", async () => {
        const hand = await (await upload({ kind: "drawing" }, PDF)).json();
        expect((await drawing({})).status).toBe(201);
        expect(files.find((f) => f._id === hand.id)).toMatchObject({ state: "pending", pendingReason: "newDrawing" });
        expect(driveFiles.size).toBe(2);
    });
});

describe("drawings are never obsolete (they're updated later)", () => {
    it("a replaced drawing can only become Old", async () => {
        const a = await (await upload({ kind: "drawing" }, PDF)).json();
        const r = await upload({ kind: "drawing", replaces: a.id, replacedAs: "obsolete" }, PDF);
        expect(r.status).toBe(400);
        expect(await r.json()).toMatchObject({ code: "DRAWING_CANT_BE_OBSOLETE", fields: ["replacedAs"] });
        expect(files).toHaveLength(1);
        expect(files[0]).toMatchObject({ state: "current" });
        expect(driveFiles.size).toBe(1);
    });
    it("the admin can't make a drawing obsolete; G-code still can", async () => {
        const d = await (await upload({ kind: "drawing" }, PDF)).json();
        const r = await post(`/admin/production-files/${d.id}/trash`, {}, "admin");
        expect(r.status).toBe(400);
        expect(await r.json()).toMatchObject({ code: "DRAWING_CANT_BE_OBSOLETE" });
        expect(files[0].state).toBe("current");
        expect(files[0].trashedAt).toBeUndefined();
        const g = await (await upload({}, GCODE)).json();
        expect((await post(`/admin/production-files/${g.id}/trash`, {}, "admin")).status).toBe(204);
    });
    it("Publish BOM: a part with only a pending drawing is Up to date or Old, never Obsolete; nothing changes on refusal", async () => {
        await drawing({});
        await drawing({ mv: H("f") });
        await settle();
        expect(files[0]).toMatchObject({ state: "pending", kind: "drawing" });
        const refused = await post("/db/part/files/states", { states: { [PART]: "obsolete" } });
        expect(refused.status).toBe(400);
        expect(await refused.json()).toMatchObject({ code: "DRAWING_CANT_BE_OBSOLETE", partIDs: [PART] });
        expect(files[0]).toMatchObject({ state: "pending" });
        expect(files[0].trashedAt).toBeUndefined();
        expect((await post("/db/part/files/states", { states: { [PART]: "old" } })).status).toBe(200);
        expect(files[0]).toMatchObject({ state: "old" });
    });
    it("Publish BOM: Obsolete for a part with G-code and a drawing pending trashes the G-code and makes the drawing Old", async () => {
        const g = await (await upload({}, GCODE)).json();
        await drawing({});
        await drawing({ mv: H("f") });
        parts[0].geometryHash = "hash-4";
        await post("/db/part/files/pending", { partIDs: [PART] });
        await settle();
        const d = files.find((f) => f.kind === "drawing" && f.state === "pending")!;
        expect(files.find((f) => f._id === g.id)).toMatchObject({ state: "pending" });
        const r = await post("/db/part/files/states", { states: { [PART]: "obsolete" } });
        expect(r.status).toBe(200);
        await settle();
        expect(files.find((f) => f._id === g.id)).toMatchObject({ state: "obsolete" });
        await vi.waitFor(() => expect(driveFiles.get(files.find((f) => f._id === g.id)!.driveFileId)!.trashed).toBe(true));
        expect(files.find((f) => f._id === g.id)!.trashedAt).toBeTruthy();
        expect(files.find((f) => f._id === d._id)).toMatchObject({ state: "old" });
        expect(files.find((f) => f._id === d._id)!.trashedAt).toBeUndefined();
        const trashes = events.filter((e) => e.kind === "productionFile.trash");
        expect(trashes.map((e) => e.details.fileId)).toEqual([g.id]);
    });
});

describe("drawing previews (#40): the first page as a PNG, following its drawing", () => {
    const previewOf = (drawingId: string) => files.find((f) => f.kind === "preview" && f.previewOf === drawingId);
    it("a saved drawing gets a preview next to it, named after it; lists show it only as previewId", async () => {
        previews.setPreviewRendererForTests(withPreview);
        const d = await (await drawing({})).json();
        await previews.previewsSettled();
        await settle();
        const p = previewOf(d.id)!;
        expect(p).toMatchObject({ kind: "preview", partID: PART, mimeType: "image/png", state: "current", uploadedBy: "server" });
        expect(p.workOrderID).toBeUndefined();
        expect(driveFiles.get(p.driveFileId)).toMatchObject({ name: "2714-1102-drawing v3 Up to date (preview).png", parents: ["fold_drawRoot0000001_2714_1000"] });
        const list = await (await get("/db/workOrder/id/wo-1/files")).json();
        expect(list.files).toEqual([]);
        expect(list.drawings).toHaveLength(1);
        expect(list.drawings[0]).toMatchObject({ id: d.id, previewId: p._id });
    });
    it("served like a picture, only while its drawing is there", async () => {
        previews.setPreviewRendererForTests(withPreview);
        const d = await (await drawing({})).json();
        await previews.previewsSettled();
        const p = previewOf(d.id)!;
        const r = await get(`/db/workOrder/files/${p._id}/content`);
        expect(r.status).toBe(200);
        expect(r.headers.get("content-type")).toBe("image/png");
        expect(r.headers.get("content-disposition")).toMatch(/^inline;/);
        expect(r.headers.get("x-content-type-options")).toBe("nosniff");
        expect(r.headers.get("content-security-policy")).toBe("sandbox; default-src 'none'");
        expect(r.headers.get("cache-control")).toBe("private, no-cache");
        expect(Buffer.from(await r.arrayBuffer()).equals(PREVIEW_PNG)).toBe(true);
        // A drawing trashed before drawings stopped being obsolete: its preview isn't served.
        files.find((f) => f._id === d.id)!.trashedAt = new Date();
        expect((await get(`/db/workOrder/files/${p._id}/content`)).status).toBe(404);
        delete files.find((f) => f._id === d.id)!.trashedAt;
        // Not a PNG in Drive (whatever happened): not served.
        driveFiles.get(p.driveFileId)!.data = Buffer.from("%PDF-1.7");
        expect((await get(`/db/workOrder/files/${p._id}/content`)).status).toBe(404);
    });
    it("a made preview logs one line: the drawing id, total and render times and size only", async () => {
        const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
        previews.setPreviewRendererForTests(withPreview);
        const d = await (await upload({ kind: "drawing", label: "secret plate.pdf" }, PDF)).json();
        await previews.previewsSettled();
        const lines = log.mock.calls.map((c) => c.join(" ")).filter((l) => l.startsWith("[drawing preview]"));
        expect(lines).toHaveLength(1);
        expect(lines[0]).toMatch(new RegExp(`^\\[drawing preview\\] made for ${d.id} in \\d+ ms \\(render \\d+ ms, ${PREVIEW_PNG.length} B\\)$`));
        expect(lines[0]).not.toMatch(/secret|plate|2714/i);
        log.mockRestore();
    });
    it("a failed render: the drawing is saved, no preview, the log says the drawing id and a reason only", async () => {
        const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
        previews.setPreviewRendererForTests(async () => ({ ok: false, reason: "pdfjs: InvalidPDFException" }));
        const r = await upload({ kind: "drawing", label: "secret plate.pdf" }, PDF);
        expect(r.status).toBe(201);
        const d = await r.json();
        await previews.previewsSettled();
        expect(previewOf(d.id)).toBeUndefined();
        const logged = warn.mock.calls.map((c) => c.join(" ")).join("\n");
        expect(logged).toContain(d.id);
        expect(logged).toContain("InvalidPDFException");
        expect(logged).not.toMatch(/secret|Plate|2714/);
        warn.mockRestore();
    });
    it("the renderer's output is checked again: not a PNG means no preview", async () => {
        previews.setPreviewRendererForTests(async () => ({ ok: true, png: Buffer.from("<svg onload=alert(1)>") }));
        const d = await (await drawing({})).json();
        await previews.previewsSettled();
        expect(previewOf(d.id)).toBeUndefined();
    });
    it("follows its drawing: Old moves both into the archive, renamed", async () => {
        previews.setPreviewRendererForTests(withPreview);
        const first = await (await drawing({})).json();
        await previews.previewsSettled();
        await drawing({ mv: H("f") });
        await previews.previewsSettled();
        await settle();
        expect(previewOf(first.id)).toMatchObject({ state: "pending" });
        expect((await post("/db/part/files/states", { states: { [PART]: "old" } })).status).toBe(200);
        await settle();
        const p = previewOf(first.id)!;
        expect(p).toMatchObject({ state: "old" });
        expect(driveFiles.get(p.driveFileId)).toMatchObject({ name: "2714-1102-drawing v3 Old (preview).png", parents: ["fold_fold_drawRoot0000001_2714_1000_archive"] });
        expect(driveFiles.get(files.find((f) => f._id === first.id)!.driveFileId)!.parents).toEqual(["fold_fold_drawRoot0000001_2714_1000_archive"]);
    });
    it("can't be acted on directly: upload kind, replace, trash, pending and states ignore it", async () => {
        previews.setPreviewRendererForTests(withPreview);
        const d = await (await drawing({})).json();
        await previews.previewsSettled();
        const p = previewOf(d.id)!;
        expect((await upload({ kind: "preview" }, PNG)).status).toBe(400);
        expect((await upload({ kind: "drawing", replaces: p._id }, PDF)).status).toBe(404);
        const trash = await post(`/admin/production-files/${p._id}/trash`, {}, "admin");
        expect(trash.status).toBe(400);
        expect(await trash.json()).toMatchObject({ code: "PREVIEW_FOLLOWS_DRAWING" });
        expect(p.trashedAt).toBeUndefined();
        // The part changes: the drawing waits for a decision; its preview is never listed or decided by itself.
        parts[0].geometryHash = "hash-4";
        const pending = await (await post("/db/part/files/pending", { partIDs: [PART] })).json();
        expect(pending[0].files.map((f: Rec) => f.id)).toEqual([d.id]);
        const decided = await (await post("/db/part/files/states", { states: { [PART]: "current" } })).json();
        expect(decided.files[PART].map((f: Rec) => f.id)).toEqual([d.id]);
        await settle();
        expect(previewOf(d.id)).toMatchObject({ state: "current" });
        // Not counted with the part's drawings (the cap) or numbered among them (seq).
        const next = await (await upload({ kind: "drawing" }, PDF)).json();
        expect(next.seq).toBe(2);
    });
    it("admin backfill: queues drawings without a preview, answers at once with counts, skips those with one", async () => {
        const d = await (await drawing({})).json();
        await previews.previewsSettled();
        expect(previewOf(d.id)).toBeUndefined();
        previews.setPreviewRendererForTests(withPreview);
        expect((await post("/admin/production-files/previews", {}, "website")).status).toBe(403);
        const r = await post("/admin/production-files/previews", {}, "admin");
        expect(r.status).toBe(202);
        expect(await r.json()).toEqual({ drawings: 1, withPreview: 0, queued: 1, skipped: 0 });
        await previews.previewsSettled();
        expect(previewOf(d.id)).toBeTruthy();
        expect(await (await post("/admin/production-files/previews", {}, "admin")).json()).toEqual({ drawings: 1, withPreview: 1, queued: 0, skipped: 0 });
        const runs = audits.filter((a) => a.recordName === "Drawing previews");
        expect(runs).toHaveLength(2);
        expect(runs[0].changes).toEqual([{ field: "previews", before: null, after: "1 queued, 0 already had one, 0 skipped (queue full), of 1 drawings" }]);
    });
});

describe("Drive folders", () => {
    it("a cached folder that was trashed in Drive is found or made again", async () => {
        await upload({}, GCODE);
        trashedFolders.add("fold_cncRoot00000001_2714_1000");
        ageFolderCache();
        await upload({ kind: "picture" }, PNG);
        expect([...driveFiles.values()][1].parents).toEqual(["fold_cncRoot00000001_2714_1000_new"]);
        // An old file whose stored folder is gone goes to the archive of the new one.
        const first = files[0];
        await upload({ replaces: first._id }, GCODE);
        await settle();
        expect(driveFiles.get(first.driveFileId)!.parents).toEqual(["fold_fold_cncRoot00000001_2714_1000_new_archive"]);
    });
});

describe("the trash", () => {
    it("the database first: a download is refused at once; when Drive fails it's retried", async () => {
        const g = await (await upload({}, GCODE)).json();
        driveDown = true;
        await upload({ replaces: g.id, replacedAs: "obsolete" }, GCODE);
        await settle();
        expect(files[0]).toMatchObject({ state: "obsolete", trashPending: true });
        expect(driveFiles.get(files[0].driveFileId)!.trashed).toBeUndefined();
        expect((await get(`/db/workOrder/files/${g.id}/content`)).status).toBe(404);
        driveDown = false;
        resetTrashRetries();
        await get("/db/workOrder/id/wo-1/files");
        await vi.waitFor(() => expect(files[0].trashPending).toBeUndefined());
        expect(driveFiles.get(files[0].driveFileId)!.trashed).toBe(true);
    });
    it("admin trash: admin only; the file disappears from the list", async () => {
        const g = await (await upload({}, GCODE)).json();
        expect((await post(`/admin/production-files/${g.id}/trash`, {}, "website")).status).toBe(403);
        expect((await post(`/admin/production-files/${g.id}/trash`, {}, "admin")).status).toBe(204);
        expect(driveFiles.get(files[0].driveFileId)!.trashed).toBe(true);
        expect((await (await get("/db/workOrder/id/wo-1/files")).json()).files).toEqual([]);
        expect(files[0]).toMatchObject({ state: "obsolete", trashedBy: "Admin" });
        expect((await post(`/admin/production-files/${g.id}/trash`, {}, "admin")).status).toBe(404);
    });
    it("no restore in the app: the route is gone", async () => {
        const g = await (await upload({}, GCODE)).json();
        await post(`/admin/production-files/${g.id}/trash`, {}, "admin");
        expect((await post(`/admin/production-files/${g.id}/restore`, { state: "old" }, "admin")).status).toBe(404);
        expect(files[0]).toMatchObject({ state: "obsolete" });
        expect(driveFiles.get(files[0].driveFileId)!.trashed).toBe(true);
    });
});

describe("not configured", () => {
    it("is covered by productionRoots.test.ts (env read at start): one root unset, only that kind answers 503", () => {
        expect(process.env.GOOGLE_DRIVE_CNC_FOLDER_ID).toBeTruthy();
        expect(process.env.GOOGLE_DRIVE_DRAWINGS_FOLDER_ID).toBeTruthy();
    });
});

describe("Process (#59): a line's G-code through the processor, saved as its new version", () => {
    const SOURCE = "N10 T1 M6\nN20 G00 Z5\nN30 G28\nN40 M30\n";
    const processOf = (id: string, as = "worker", wo = "wo-1") => fetch(`${api}/db/workOrder/id/${wo}/files/${id}/process`, { method: "POST", headers: headersFor(as) });
    it("the result is a new current file (processedFrom); the old one becomes Old, pointing at it", async () => {
        const old = await (await upload({}, Buffer.from(SOURCE), "worker")).json();
        const r = await processOf(old.id);
        expect(r.status).toBe(201);
        const made = await r.json();
        expect(made).toMatchObject({ kind: "gcode", partID: PART, workOrderID: "wo-1", label: "plate op1.nc", state: "current", processedFrom: old.id, seq: 2, revision: 3, uploadedBy: "Noa Levi" });
        const { processGcode } = await import("../../../../server/services/gcode/processGcode");
        const stored = files.find((f) => f._id === made.id)!;
        expect(driveFiles.get(stored.driveFileId)!.data.toString("utf8")).toBe(processGcode(SOURCE));
        expect(files.find((f) => f._id === old.id)).toMatchObject({ state: "old", replacedBy: made.id, decidedBy: "Noa Levi" });
        await vi.waitFor(() => expect(events.some((e) => e.message?.includes("processed the G-code for Plate"))).toBe(true));
        const listed = await (await get("/db/workOrder/id/wo-1/files", "worker")).json();
        expect(JSON.stringify(listed)).toContain(`"processedFrom":"${old.id}"`);
        // Once only: neither the result nor the replaced file can be processed again.
        const again = await processOf(made.id);
        expect(again.status).toBe(409);
        expect(await again.json()).toMatchObject({ code: "ALREADY_PROCESSED" });
        expect(await (await processOf(old.id)).json()).toMatchObject({ code: "FILE_NOT_CURRENT" });
    });
    it("a processor error: 422 with its message, and nothing changes", async () => {
        const old = await (await upload({}, Buffer.from("T9 M6\nM30\n"))).json();
        const uploads = driveCalls.filter((c) => c.startsWith("upload")).length;
        const r = await processOf(old.id);
        expect(r.status).toBe(422);
        expect(await r.json()).toMatchObject({ code: "PROCESS_FAILED", message: 'Unknown or missing tool at line: "T9 M6". Check that a valid T-word (defined in tools.csv) precedes this M06.' });
        expect(files).toHaveLength(1);
        expect(files[0].state).toBe("current");
        expect(driveCalls.filter((c) => c.startsWith("upload")).length).toBe(uploads);
    });
    it("over 5 MB isn't processed: 422, nothing changes", async () => {
        const big = await (await upload({}, Buffer.alloc(5 * 1024 * 1024 + 1, "G0 X1\n"), "worker")).json();
        const r = await processOf(big.id);
        expect(r.status).toBe(422);
        expect(await r.json()).toMatchObject({ code: "PROCESS_FAILED", message: "Files over 5 MB can't be processed" });
        expect(files).toHaveLength(1);
    });
    it("a file processed by hand already is refused", async () => {
        const old = await (await upload({}, Buffer.from("T1 M6\nG92.1 (reset G92 offsets)\nM30\n"))).json();
        expect(await (await processOf(old.id)).json()).toMatchObject({ code: "ALREADY_PROCESSED" });
        expect(files).toHaveLength(1);
    });
    it("only this work order's G-code, signed in", async () => {
        const gcode = await (await upload({}, Buffer.from(SOURCE), "worker")).json();
        const picture = await (await upload({ kind: "picture", label: "p.png" }, PNG, "worker")).json();
        expect(await (await processOf(picture.id)).json()).toMatchObject({ code: "NOT_GCODE" });
        orders.push({ id: "wo-2", name: "Other", bomID: "bom-1", parts: [{ partID: PART }] });
        expect((await processOf(gcode.id, "worker", "wo-2")).status).toBe(404);
        expect((await processOf(gcode.id, "worker", "wo-gone")).status).not.toBe(201);
        expect((await processOf(gcode.id, "none")).status).toBe(401);
        expect((await processOf("not-an-id")).status).toBe(400);
        expect(files.filter((f) => f.kind === "gcode")).toHaveLength(1);
    });
});
