/**
 * Security review L1, live on Render: X-Forwarded-For arrives as
 * <client>, <Cloudflare>, <Render internal>, from a Render socket peer. With
 * TRUST_PROXY_HOPS 3 (the default) req.ip is the client; entries a client
 * forges further left are ignored; a private req.ip is flagged.
 */
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Loading the whole app (mongoose, googleapis...) can take well over the
// default 10 s hook limit on a busy machine (several test runs at once).
vi.setConfig({ hookTimeout: 120_000, testTimeout: 60_000 });

const ADMIN = "a".repeat(40);
let server: Server;
let api = "";
let auth: typeof import("../../../../server/middleware/auth");

beforeAll(async () => {
    delete process.env.TRUST_PROXY_HOPS;
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.ADMIN_SECRET = ADMIN;
    process.env.ALLOWED_EMAILS_FILES = "no-such-file.csv";
    auth = await import("../../../../server/middleware/auth");
    ((await import("../../../../server/services/drive/driveClient")).drive as any).checkConnection = async () => ({ connected: true });
    const none = (): any => ({ lean: async () => [], sort: () => none(), limit: () => none() });
    const UnsignedWrite = (await import("../../../../server/models/UnsignedWrite")).default as any;
    UnsignedWrite.find = none;
    UnsignedWrite.bulkWrite = async () => ({});
    ((await import("../../../../server/models/WorkOrder")).default as any).countDocuments = async () => 0;
    ((await import("../../../../server/models/Event")).default as any).create = async () => ({});
    const app = (await import("../../../../server/app")).default;
    server = app.listen(0, "127.0.0.1");
    await new Promise((resolve) => server.once("listening", resolve));
    api = `http://127.0.0.1:${(server.address() as any).port}/api`;
});
afterAll(() => server?.close());

/** proxyCheck as the server saw a request with this X-Forwarded-For (the socket peer, 127.0.0.1, stands for Render's). */
async function seenAs(forwardedFor?: string) {
    const r = await fetch(`${api}/admin/status`, {
        headers: { "x-client-secret": "test-client-secret", "x-admin-secret": ADMIN, ...(forwardedFor ? { "X-Forwarded-For": forwardedFor } : {}) },
    });
    expect(r.status).toBe(200);
    return (await r.json()).proxyCheck;
}

describe("trust proxy on Render", () => {
    it("req.ip is the client in Render's real chain", async () => {
        const check = await seenAs("203.0.113.9, 172.71.150.5, 10.28.153.94");
        expect(check).toMatchObject({ trustProxyHops: 3, ip: "203.0.113.9", ipIsPrivate: false });
    });
    it("a forged leftmost entry is ignored", async () => {
        expect((await seenAs("6.6.6.6, 203.0.113.9, 172.71.150.5, 10.28.153.94")).ip).toBe("203.0.113.9");
        expect((await seenAs("1.1.1.1, 2.2.2.2, 203.0.113.9, 172.71.150.5, 10.28.153.94")).ip).toBe("203.0.113.9");
    });
    it("an IPv6 client too", async () => {
        expect((await seenAs("2001:db8::7, 172.71.150.5, 10.28.153.94")).ip).toBe("2001:db8::7");
    });
    it("a private req.ip is flagged (the hop count would be wrong)", async () => {
        const check = await seenAs("10.28.153.94");
        expect(check.ipIsPrivate).toBe(true);
    });
});

describe("isPrivateAddress", () => {
    it("knows private, loopback, link-local and CGNAT addresses", () => {
        for (const ip of ["10.28.153.94", "10.24.43.27", "172.16.0.1", "172.31.255.255", "192.168.1.1", "127.0.0.1", "::1", "::ffff:10.0.0.1", "fd00::1", "fe80::1", "100.64.0.1", "unknown"]) {
            expect(auth.isPrivateAddress(ip), ip).toBe(true);
        }
        for (const ip of ["203.0.113.9", "172.71.150.5", "8.8.8.8", "2001:db8::7", "::ffff:8.8.8.8"]) {
            expect(auth.isPrivateAddress(ip), ip).toBe(false);
        }
    });
});
