/**
 * Security review M2 (rest): STL / Parasolid downloads on the public file
 * route are limited per IP (1,000 files and 1 GB a day); images aren't.
 */
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const STL_FOLDER = "stl_folder_id_12345678";
const BIG_STL = "big_stl_file_000000001";
const OTHER_STL = "other_stl_file_0000001";
const IMAGE = "team_image_00000000001";
let server: Server;
let api = "";
let downloads = 0;
let limiter: typeof import("./services/downloadLimiter");
const meta: Record<string, { mimeType: string; size: string }> = {
    [BIG_STL]: { mimeType: "model/stl", size: String(600 * 1024 * 1024) },
    [OTHER_STL]: { mimeType: "model/stl", size: String(600 * 1024 * 1024) },
    [IMAGE]: { mimeType: "image/png", size: "1000" },
};

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.ALLOWED_EMAILS_FILES = "no-such-file.csv";
    process.env.GOOGLE_DRIVE_STL_FOLDER_ID = STL_FOLDER;
    limiter = await import("./services/downloadLimiter");
    const { drive } = await import("./services/driveClient");
    const service = drive as any;
    service.drive = { files: { get: async ({ fileId }: { fileId: string }) => ({ data: { parents: [STL_FOLDER], ...meta[fileId] } }) } };
    service.getFileContent = async (id: string) => {
        downloads++;
        return { data: Buffer.from("solid x"), mimeType: meta[id]?.mimeType ?? "application/octet-stream" };
    };
    const app = (await import("./app")).default;
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    api = `http://127.0.0.1:${(server.address() as any).port}/api/drive/file/id`;
});
afterAll(() => server?.close());

const get = (id: string) => fetch(`${api}/${id}`);

describe("STL / Parasolid downloads per IP", () => {
    it("are refused once the day's bytes are used, before asking Drive for the content", async () => {
        expect((await get(BIG_STL)).status).toBe(200);
        const before = downloads;
        const r = await get(OTHER_STL);
        expect(r.status).toBe(429);
        expect(Number(r.headers.get("retry-after"))).toBeGreaterThan(0);
        expect(downloads).toBe(before);
    });
    it("images are still served", async () => {
        expect((await get(IMAGE)).status).toBe(200);
    });
    it("1,000 files a day, then wait", () => {
        const req = { ip: "10.9.9.9", socket: {} } as any;
        const now = Date.now();
        for (let i = 0; i < 1000; i++) expect(limiter.takeDownload(req, 1000, now)).toBe(0);
        const wait = limiter.takeDownload(req, 1000, now);
        expect(wait).toBeGreaterThan(0);
        // One file comes back every 86.4 s.
        expect(limiter.takeDownload(req, 1000, now + 90_000)).toBe(0);
    });
});
