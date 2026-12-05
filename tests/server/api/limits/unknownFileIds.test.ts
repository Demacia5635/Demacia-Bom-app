/**
 * Security review M2: the public file route and made-up IDs. "Not a team
 * file" answers are cached apart (so they can't push real files out) and only
 * for a while; IDs that cost Drive requests and aren't team files are limited
 * per IP (120, then 429), while known files are still served.
 */
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Loading the whole app (mongoose, googleapis...) can take well over the
// default 10 s hook limit on a busy machine (several test runs at once).
vi.setConfig({ hookTimeout: 120_000, testTimeout: 60_000 });

const IMAGE_FOLDER = "image_folder_id_123456";
const REAL = "real_team_image_000001";
let server: Server;
let api = "";
let driveCalls = 0;
let service: any;

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.ALLOWED_EMAILS_FILES = "no-such-file.csv";
    process.env.GOOGLE_DRIVE_IMAGE_FOLDER_ID = IMAGE_FOLDER;
    const { drive } = await import("../../../../server/services/drive/driveClient");
    service = drive;
    // Drive itself: REAL and real_team_* files are in the image folder; anything else is unknown.
    service.drive = {
        files: {
            get: async ({ fileId }: { fileId: string }) => {
                driveCalls++;
                if (fileId.startsWith("real_team_")) return { data: { parents: [IMAGE_FOLDER] } };
                throw Object.assign(new Error("not found"), { code: 404 });
            },
        },
    };
    service.getFileContent = async () => ({ data: Buffer.from("png"), mimeType: "image/png" });
    const app = (await import("../../../../server/app")).default;
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    api = `http://127.0.0.1:${(server.address() as any).port}/api/drive/file/id`;
});
afterAll(() => server?.close());

const get = (id: string) => fetch(`${api}/${id}`);
const madeUp = (i: number) => `made_up_id_${String(i).padStart(10, "0")}`;

describe("the team-file cache", () => {
    it("keeps real files apart from made-up IDs", async () => {
        expect((await get(REAL)).status).toBe(200);
        for (let i = 0; i < 1500; i++) await service.isInTeamFolders(`junk_${String(i).padStart(10, "0")}`);
        expect(service.teamFileCacheStats()).toEqual({ teamFiles: 1, notTeamFiles: 1000 });
        expect(service.knownTeamFile(REAL)).toBe(true);
    });
    it("forgets a 'not a team file' answer after 10 minutes", async () => {
        await service.isInTeamFolders("later_team_file_01");
        expect(service.knownTeamFile("later_team_file_01")).toBe(false);
        expect(service.knownTeamFile("later_team_file_01", Date.now() + 11 * 60 * 1000)).toBeUndefined();
    });
});

describe("misses per IP", () => {
    // Freeze Date only (timers and sockets stay real): a slow machine mustn't
    // refill the bucket while the test runs.
    beforeAll(() => { vi.useFakeTimers({ toFake: ["Date"] }); });
    afterAll(() => { vi.useRealTimers(); });
    it("allow 120 unknown IDs, then answer 429 without asking Drive", async () => {
        const statuses: number[] = [];
        for (let i = 0; i < 125; i++) statuses.push((await get(madeUp(i))).status);
        expect(statuses.slice(0, 120).every((s) => s === 404)).toBe(true);
        expect(statuses.slice(120).every((s) => s === 429)).toBe(true);
        const before = driveCalls;
        const r = await get(madeUp(999));
        expect(r.status).toBe(429);
        expect(Number(r.headers.get("retry-after"))).toBeGreaterThan(0);
        expect(driveCalls).toBe(before);
    });
    it("still serve a known team file", async () => {
        expect((await get(REAL)).status).toBe(200);
    });
    it("still answer 404 for an ID already known to be missing (no Drive request)", async () => {
        expect((await get(madeUp(0))).status).toBe(404);
    });
});
