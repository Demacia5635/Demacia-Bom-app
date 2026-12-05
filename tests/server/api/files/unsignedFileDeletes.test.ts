/**
 * Security review H4, last gap: without a session, a save may clear only STL /
 * Parasolid, and a Drive file may be deleted only if a save just moved a
 * record off it. A 5.x publish (replace, then delete the old file; or untick
 * STL, then delete it) still works; signed-in deletes aren't checked.
 */
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { serverMongoose } from "../../helpers/testApp";

// Loading the whole app (mongoose, googleapis...) can take well over the
// default 10 s hook limit on a busy machine (several test runs at once).
vi.setConfig({ hookTimeout: 120_000, testTimeout: 60_000 });

const D = "0123456789abcdef01234567", W = "89abcdef0123456789abcdef", E = "fedcba9876543210fedcba98";
const PART_ID = `${D}_w_${W}_${E}_JHD`;
const OLD_IMAGE = "old_image_of_the_part_1";
const OLD_STL = "old_stl_of_the_part_1234";
const OLD_PARASOLID = "old_x_t_of_the_part_1234";
const NEW_IMAGE = "new_image_just_uploaded1";
const SOMEONE_ELSES = "file_nobody_moved_off_12";
let server: Server;
let api = "";
let token = "";
let part: Record<string, any> = {};
const trashed: string[] = [];

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.ADMIN_EMAIL = "member@example.com";
    process.env.ALLOWED_EMAILS_FILES = "no-such-file.csv";
    const session = await import("../../../../server/services/auth/session");
    token = session.createSession({ email: "member@example.com", name: "M", role: "admin", client: "extension" }).token;
    const { drive } = await import("../../../../server/services/drive/driveClient");
    Object.assign(drive as any, {
        getFile: async () => { throw Object.assign(new Error("not found"), { code: 404 }); },
        isInTeamFolders: async () => true,
        deleteFile: async (id: string) => { trashed.push(id); },
    });
    const none = (): any => ({ lean: async () => [], sort: () => none(), limit: () => none() });
    const Part = (await import("../../../../server/models/Part")).default as any;
    // By ID: the part. By file ($or of file fields): the part if it still points at that file.
    Part.findOne = (filter: any) => ({
        lean: async () => {
            if (!filter.$or) return { ...part };
            return filter.$or.some((f: Record<string, string>) => Object.entries(f).every(([k, v]) => part[k] === v)) ? { ...part } : null;
        },
    });
    Part.find = none;
    Part.findOneAndUpdate = (_q: unknown, update: any) => {
        part = { ...part, ...update.$set };
        return { value: part, lastErrorObject: { updatedExisting: true } };
    };
    const Bom = (await import("../../../../server/models/Bom")).default as any;
    Bom.findOne = () => ({ lean: async () => null });
    Bom.find = none;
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

const headers = (signedIn: boolean) => ({ "x-client-secret": "test-client-secret", "Content-Type": "application/json", ...(signedIn ? { Authorization: `Bearer ${token}` } : {}) });
const save = (body: Record<string, unknown>, signedIn = false) =>
    fetch(`${api}/db/part/id/${PART_ID}`, { method: "POST", headers: headers(signedIn), body: JSON.stringify(body) });
const remove = (fileId: string, signedIn = false) => fetch(`${api}/drive/file/id/${fileId}`, { method: "DELETE", headers: headers(signedIn) });
const reset = () => { part = { id: PART_ID, name: "Plate", revision: 1, avatarID: OLD_IMAGE, stlLink: OLD_STL, parasolidLink: OLD_PARASOLID }; };

describe("a 5.x publish without a session", () => {
    it("replaces the image, then deletes the old one", async () => {
        reset();
        (await import("../../../../server/services/auth/recentUploads")).rememberUpload(NEW_IMAGE);
        expect((await save({ name: "Plate", avatarID: NEW_IMAGE, stlLink: OLD_STL, parasolidLink: OLD_PARASOLID })).status).toBeLessThan(300);
        expect((await remove(OLD_IMAGE)).status).toBe(204);
        expect(trashed).toContain(OLD_IMAGE);
    });
    it("unticks STL and Parasolid, then deletes them", async () => {
        reset();
        expect((await save({ name: "Plate", avatarID: OLD_IMAGE, stlLink: "", parasolidLink: "" })).status).toBeLessThan(300);
        expect((await remove(OLD_STL)).status).toBe(204);
        expect((await remove(OLD_PARASOLID)).status).toBe(204);
    });
    it("can't delete the same file twice", async () => {
        expect((await remove(OLD_STL)).status).toBe(403);
    });
});

describe("without a session", () => {
    it("clearing the image is refused", async () => {
        reset();
        const r = await save({ avatarID: "" });
        expect(r.status).toBe(403);
        expect((await r.json()).fields).toEqual(["avatarID"]);
    });
    it("clearing driveFileId is refused", async () => {
        reset();
        part.driveFileId = "old_drive_file_id_12345";
        expect((await save({ driveFileId: "" })).status).toBe(403);
    });
    it("an empty field that was already empty is fine", async () => {
        reset();
        delete part.avatarID;
        expect((await save({ name: "Plate", avatarID: "" })).status).toBeLessThan(300);
    });
    it("deleting a file no save moved off is refused", async () => {
        const r = await remove(SOMEONE_ELSES);
        expect(r.status).toBe(403);
        expect((await r.json()).code).toBe("FILE_DELETE_NEEDS_SIGN_IN");
        expect(trashed).not.toContain(SOMEONE_ELSES);
    });
    it("a file still in use can't be deleted even after being moved off and back", async () => {
        reset();
        (await import("../../../../server/services/auth/recentUploads")).rememberUpload(NEW_IMAGE);
        await save({ avatarID: NEW_IMAGE });
        await save({ avatarID: OLD_IMAGE }, true);
        expect((await remove(OLD_IMAGE)).status).toBe(409);
    });
});

describe("signed in", () => {
    it("may clear the image and delete any unused team file", async () => {
        reset();
        expect((await save({ avatarID: "" }, true)).status).toBeLessThan(300);
        expect((await remove(SOMEONE_ELSES, true)).status).toBe(204);
    });
});
