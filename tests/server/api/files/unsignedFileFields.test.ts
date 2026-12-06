/**
 * Security review H4, second half: without a session, a part or BOM save may
 * point a file field only at a fresh upload (uploaded through this server, or
 * created in the last 6 hours in the team folders). Unchanged and cleared
 * fields stay allowed (the old extension clears STL / Parasolid when they're
 * unticked); signed-in saves aren't checked.
 */
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { serverMongoose } from "../../helpers/testApp";

// Loading the whole app (mongoose, googleapis...) can take well over the
// default 10 s hook limit on a busy machine (several test runs at once).
vi.setConfig({ hookTimeout: 120_000, testTimeout: 60_000 });

const D = "0123456789abcdef01234567", W = "89abcdef0123456789abcdef", E = "fedcba9876543210fedcba98";
const PART_ID = `${D}_w_${W}_${E}_JHD`;
const BOM_ID = `${D}_w_${W}_${E}_BOM1`;
const OLD = "old_file_of_this_part_1";
const OTHER = "file_of_another_part_22";
const NEW_BY_DRIVE = "new_upload_seen_in_drive";
const NEW_HERE = "new_upload_through_server";
const LEGACY_URL = "https://legacy.example.com/robot.png";
const PNG = "data:image/png;base64,iVBORw0KGgo=";
let server: Server;
let api = "";
let token = "";
let rememberUpload: (id: string) => void;

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.ADMIN_EMAIL = "member@example.com";
    process.env.ALLOWED_EMAILS_FILES = "no-such-file.csv";
    const session = await import("../../../../server/services/auth/session");
    token = session.createSession({ email: "member@example.com", name: "M", role: "admin", client: "extension" }).token;
    ({ rememberUpload } = await import("../../../../server/services/auth/recentUploads"));
    const { drive } = await import("../../../../server/services/drive/driveClient");
    const created: Record<string, string> = {
        [OLD]: "2026-11-01T00:00:00Z",
        [OTHER]: "2026-11-20T00:00:00Z",
        [NEW_BY_DRIVE]: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
    };
    Object.assign(drive as any, {
        getFile: async (id: string) => {
            if (!created[id]) throw Object.assign(new Error("not found"), { code: 404 });
            return { id, name: id, mimeType: "image/png", createdTime: created[id] };
        },
        isInTeamFolders: async () => true,
    });
    const none = (): any => ({ lean: async () => [], sort: () => none(), limit: () => none() });
    const Part = (await import("../../../../server/models/Part")).default as any;
    const part = { id: PART_ID, name: "Plate", revision: 1, avatarID: OLD, stlLink: OLD + "s" };
    Part.findOne = () => ({ lean: async () => part });
    Part.find = none;
    Part.findOneAndUpdate = (_q: unknown, update: any) => ({ value: { ...part, ...update.$set }, lastErrorObject: { updatedExisting: true } });
    const Bom = (await import("../../../../server/models/Bom")).default as any;
    // imageUrl: a link stored before L9 (the live data has none, but one must stay saveable unchanged).
    const bom = { id: BOM_ID, name: "Robot", avatarID: OLD, imageUrl: LEGACY_URL };
    Bom.findOne = () => ({ lean: async () => bom });
    Bom.find = none;
    Bom.findOneAndUpdate = (_q: unknown, update: any) => ({ value: { ...bom, ...update.$set }, lastErrorObject: { updatedExisting: true } });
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

const save = (kind: "part" | "bom", body: Record<string, unknown>, signedIn = false) =>
    fetch(`${api}/db/${kind}/id/${kind === "part" ? PART_ID : BOM_ID}`, {
        method: "POST",
        headers: { "x-client-secret": "test-client-secret", "Content-Type": "application/json", ...(signedIn ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(body),
    });

describe("unsigned part saves and file fields", () => {
    it("allow an unchanged file", async () => expect((await save("part", { name: "Plate", avatarID: OLD })).status).toBeLessThan(300));
    it("allow clearing a file (STL unticked)", async () => expect((await save("part", { stlLink: "" })).status).toBeLessThan(300));
    it("allow a file uploaded through this server", async () => {
        rememberUpload(NEW_HERE);
        expect((await save("part", { avatarID: NEW_HERE })).status).toBeLessThan(300);
    });
    it("allow a file Drive says was created minutes ago (after a restart)", async () => {
        expect((await save("part", { avatarID: NEW_BY_DRIVE })).status).toBeLessThan(300);
    });
    it("refuse pointing at an older file (another part's)", async () => {
        const r = await save("part", { avatarID: OTHER });
        expect(r.status).toBe(403);
        const body = await r.json();
        expect(body.code).toBe("FILE_CHANGE_NEEDS_SIGN_IN");
        expect(body.fields).toEqual(["avatarID"]);
    });
    it("refuse an ID Drive doesn't know, and a URL", async () => {
        expect((await save("part", { stlLink: "made_up_id_1234567890" })).status).toBe(403);
        // A URL isn't an image value at all (security review L9): 400, before the sign-in check.
        expect((await save("part", { avatarID: "https://example.com/x.png" })).status).toBe(400);
    });
});

describe("signed-in saves", () => {
    it("aren't checked", async () => expect((await save("part", { avatarID: OTHER }, true)).status).toBeLessThan(300));
});

describe("image fields (security review L9): a Drive file ID, a data: image or empty", () => {
    it("refuse a URL even signed in, on parts and BOMs, naming the field", async () => {
        for (const [kind, field] of [["part", "avatarID"], ["part", "imageUrl"], ["bom", "driveFileId"], ["bom", "avatarID"]] as const) {
            const r = await save(kind, { name: kind === "bom" ? "Robot" : "Plate", [field]: "https://evil.example.com/track.png" }, true);
            expect(r.status).toBe(400);
            const body = await r.json();
            expect(body.fields).toEqual([field]);
            expect(body.message).toBe(`${field} must be a Drive file ID, a data:image (png, jpeg, gif or webp) or empty`);
        }
    });
    it("refuse an SVG data image, a path and a non-text value", async () => {
        for (const avatarID of ["data:image/svg+xml;base64,PHN2Zz4=", "/api/drive/file/id/abcdefghijkl", "javascript:alert(1)", 12345678901, { $ne: "" }])
            expect((await save("part", { avatarID }, true)).status).toBe(400);
    });
    it("take a Drive file ID, a png/jpeg/gif/webp data image, \"\" and null", async () => {
        for (const avatarID of [OTHER, PNG, "data:image/webp;base64,UklGRg==", "", null])
            expect((await save("part", { avatarID }, true)).status).toBeLessThan(300);
    });
    it("take a stored value sent back unchanged, even one from before the rule", async () => {
        expect((await save("bom", { name: "Robot", imageUrl: LEGACY_URL }, true)).status).toBeLessThan(300);
        expect((await save("bom", { name: "Robot", imageUrl: "https://legacy.example.com/other.png" }, true)).status).toBe(400);
    });
});

describe("unsigned BOM saves", () => {
    it("refuse pointing the assembly's image at an older file", async () => expect((await save("bom", { name: "Robot", avatarID: OTHER })).status).toBe(403));
    it("allow a fresh upload", async () => expect((await save("bom", { name: "Robot", avatarID: NEW_HERE })).status).toBeLessThan(300));
});
