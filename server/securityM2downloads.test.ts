/**
 * Security review M2 (rest): STL / Parasolid downloads on the public file
 * route are limited per IP (1,000 files and 1 GB a day); images aren't. Each
 * caller is charged, even when simultaneous requests share one Drive
 * download, and one caller's 429 doesn't reach the others sharing it.
 */
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const MB = 1024 * 1024;
const STL_FOLDER = "stl_folder_id_12345678";
const BURST_STL = "burst_stl_file_0000001";
const BIG_STL = "big_stl_file_000000001";
const SHARED_STL = "shared_stl_no_meta_001";
const IMAGE = "team_image_00000000001";
let server: Server;
let port = 0;
let downloads = 0;
let service: any;
let limiter: typeof import("./services/downloadLimiter");
let openGate: () => void = () => {};
let gate: Promise<void> = Promise.resolve();
/** Drive's metadata; SHARED_STL has none, so it's charged once downloaded. */
const meta: Record<string, { mimeType: string; size: string }> = {
    [BURST_STL]: { mimeType: "model/stl", size: String(400 * MB) },
    [BIG_STL]: { mimeType: "model/stl", size: String(600 * MB) },
    [IMAGE]: { mimeType: "image/png", size: "1000" },
};
const contentSize: Record<string, number> = { [SHARED_STL]: 300 * MB };

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.ALLOWED_EMAILS_FILES = "no-such-file.csv";
    process.env.GOOGLE_DRIVE_STL_FOLDER_ID = STL_FOLDER;
    limiter = await import("./services/downloadLimiter");
    service = (await import("./services/driveClient")).drive as any;
    service.drive = { files: { get: async ({ fileId }: { fileId: string }) => ({ data: { parents: [STL_FOLDER], ...meta[fileId] } }) } };
    service.getFileContent = async (id: string) => {
        await gate;
        downloads++;
        return { data: Buffer.alloc(contentSize[id] ?? 10), mimeType: meta[id]?.mimeType ?? "model/stl" };
    };
    const app = (await import("./app")).default;
    server = app.listen(0, "::");
    await new Promise((resolve) => server.once("listening", resolve));
    port = (server.address() as any).port;
});
afterAll(() => server?.close());

const get = (id: string, host = "127.0.0.1") => fetch(`http://${host}:${port}/api/drive/file/id/${id}`);
const hold = () => { gate = new Promise((resolve) => { openGate = resolve; }); };

describe("STL / Parasolid downloads per IP", () => {
    it("charge every caller of a burst that shares one Drive download", async () => {
        await service.isInTeamFolders(BURST_STL); // Drive told us the type and size.
        hold();
        const replies = [get(BURST_STL), get(BURST_STL), get(BURST_STL)];
        await new Promise((r) => setTimeout(r, 50));
        openGate();
        const statuses = (await Promise.all(replies)).map((r) => r.status).sort();
        // 1 GB a day: two 400 MB downloads, not three, though Drive was asked once.
        expect(statuses).toEqual([200, 200, 429]);
        expect(downloads).toBe(1);
    });
    it("refuse before asking Drive when the type is known", async () => {
        await service.isInTeamFolders(BIG_STL);
        const before = downloads;
        const r = await get(BIG_STL);
        expect(r.status).toBe(429);
        expect(Number(r.headers.get("retry-after"))).toBeGreaterThan(0);
        expect(downloads).toBe(before);
    });
    it("a limited caller's 429 doesn't reach another caller sharing the download", async () => {
        hold();
        // 127.0.0.1 has about 200 MB left; ::1 has its full 1 GB.
        const limited = get(SHARED_STL, "127.0.0.1");
        const fresh = get(SHARED_STL, "[::1]");
        await new Promise((r) => setTimeout(r, 50));
        openGate();
        expect((await limited).status).toBe(429);
        expect((await fresh).status).toBe(200);
    });
    it("images are still served", async () => {
        expect((await get(IMAGE)).status).toBe(200);
    });
    it("1,000 files a day, then wait", () => {
        const req = { ip: "10.9.9.9", socket: {} } as any;
        const now = Date.now();
        for (let i = 0; i < 1000; i++) expect(limiter.takeDownload(req, 1000, now)).toBe(0);
        expect(limiter.takeDownload(req, 1000, now)).toBeGreaterThan(0);
        // One file comes back every 86.4 s.
        expect(limiter.takeDownload(req, 1000, now + 90_000)).toBe(0);
    });
});
