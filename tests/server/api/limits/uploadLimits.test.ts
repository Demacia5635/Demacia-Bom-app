/**
 * Security review H5: uploads are limited by size (5 MB images, 20 MB STL /
 * Parasolid), by bytes per IP, and by how many are read at once (3 per IP;
 * more wait their turn, and only a long queue is refused).
 */
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Loading the whole app (mongoose, googleapis...) can take well over the
// default 10 s hook limit on a busy machine (several test runs at once).
vi.setConfig({ hookTimeout: 120_000, testTimeout: 60_000 });

let server: Server;
let api = "";
let limiter: typeof import("../../../../server/services/limits/uploadLimiter");
let openGate: () => void = () => {};
let gate: Promise<void> = Promise.resolve();
let uploaded = 0;

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.ALLOWED_EMAILS_FILES = "no-such-file.csv";
    limiter = await import("../../../../server/services/limits/uploadLimiter");
    const { drive } = await import("../../../../server/services/drive/driveClient");
    (drive as any).uploadFile = async (p: any) => {
        await gate;
        uploaded++;
        return { id: `file_${String(uploaded).padStart(12, "0")}`, name: p.fileName, mimeType: p.mimeType };
    };
    ((await import("../../../../server/models/AuditEntry")).default as any).create = async () => ({});
    ((await import("../../../../server/models/UnsignedWrite")).default as any).bulkWrite = async () => ({});
    const app = (await import("../../../../server/app")).default;
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    api = `http://127.0.0.1:${(server.address() as any).port}/api/drive/file/name`;
});
afterAll(() => server?.close());

const upload = (name: string, mime: string, bytes: number) => fetch(`${api}/${name}/mime/${encodeURIComponent(mime)}`, {
    method: "POST",
    headers: { "x-client-secret": "test-client-secret", "Content-Type": "application/octet-stream" },
    body: new Uint8Array(bytes),
});
const blockUploads = () => { gate = new Promise((resolve) => { openGate = resolve; }); };
/** Waits for the uploads to reach the gate, however slow the machine is. */
const until = (check: () => boolean) => vi.waitFor(() => { if (!check()) throw new Error("not yet"); }, { timeout: 30_000, interval: 5 });

describe("size by type", () => {
    it("refuses an image over 5 MB", async () => {
        const r = await upload("big.png", "image/png", 5 * 1024 * 1024 + 1);
        expect(r.status).toBe(413);
    });
    it("still takes a 6 MB STL", async () => {
        const r = await upload("part.stl", "model/stl", 6 * 1024 * 1024);
        expect(r.status).toBe(201);
    });
});

describe("uploads at once", () => {
    it("reads 3 per IP at a time; the others wait and then succeed", async () => {
        blockUploads();
        const replies = Array.from({ length: 7 }, (_, i) => upload(`t${i}.png`, "image/png", 1000));
        await until(() => limiter.uploadStats().active === 3 && limiter.uploadStats().waiting === 4);
        expect(limiter.uploadStats()).toEqual({ active: 3, waiting: 4 });
        openGate();
        const statuses = (await Promise.all(replies)).map((r) => r.status);
        expect(statuses).toEqual(Array(7).fill(201));
        expect(limiter.uploadStats()).toEqual({ active: 0, waiting: 0 });
    });
    it("refuses with 429 once 30 are already waiting from one IP", async () => {
        blockUploads();
        const replies = Array.from({ length: 3 + limiter.MAX_WAITING_PER_IP }, (_, i) => upload(`q${i}.png`, "image/png", 100));
        await until(() => limiter.uploadStats().waiting === limiter.MAX_WAITING_PER_IP);
        const extra = await upload("one-too-many.png", "image/png", 100);
        expect(extra.status).toBe(429);
        expect(Number(extra.headers.get("retry-after"))).toBeGreaterThan(0);
        openGate();
        expect((await Promise.all(replies)).every((r) => r.status === 201)).toBe(true);
    });
});

describe("bytes per IP", () => {
    it("refuses an upload once the day's bytes are used up", async () => {
        // Use up the budget as if 2 GB had been read from this IP.
        limiter.chargeUploadBody({ ip: "127.0.0.1", socket: {} } as any, { locals: {} } as any, { length: 2.2 * 1024 ** 3 } as any);
        limiter.chargeUploadBody({ ip: "::ffff:127.0.0.1", socket: {} } as any, { locals: {} } as any, { length: 2.2 * 1024 ** 3 } as any);
        const r = await upload("late.png", "image/png", 1000);
        expect(r.status).toBe(429);
        expect(Number(r.headers.get("retry-after"))).toBeGreaterThan(0);
    });
});
