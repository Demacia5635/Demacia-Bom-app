/**
 * Every per-IP limit counts an IPv6 address by its /64 (one attacker gets a
 * whole /64 and could rotate through it); IPv4 stays per address, also when
 * written as ::ffff:a.b.c.d.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";

// Loading the server's modules (mongoose...) can take well over the default
// 10 s hook limit on a busy machine (several test runs at once).
vi.setConfig({ hookTimeout: 120_000, testTimeout: 60_000 });

let auth: typeof import("../../../../server/middleware/auth");
let downloads: typeof import("../../../../server/services/limits/downloadLimiter");
let misses: typeof import("../../../../server/services/limits/fileMissLimiter");

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.ADMIN_SECRET = "r".repeat(40);
    ((await import("../../../../server/models/Event")).default as any).create = async () => ({});
    auth = await import("../../../../server/middleware/auth");
    downloads = await import("../../../../server/services/limits/downloadLimiter");
    misses = await import("../../../../server/services/limits/fileMissLimiter");
});

const req = (ip: string) => ({ ip, socket: {}, method: "GET", originalUrl: "/api/admin/status", headers: {} }) as any;

describe("limitKeyOf", () => {
    it("keeps IPv4 as is, also IPv4-mapped IPv6", () => {
        expect(auth.limitKeyOf("203.0.113.7")).toBe("203.0.113.7");
        expect(auth.limitKeyOf("::ffff:203.0.113.7")).toBe("203.0.113.7");
        expect(auth.limitKeyOf("::FFFF:127.0.0.1")).toBe("127.0.0.1");
    });
    it("groups IPv6 by /64, however it's written", () => {
        const key = "2001:db8:aa:1::/64";
        expect(auth.limitKeyOf("2001:db8:aa:1::1")).toBe(key);
        expect(auth.limitKeyOf("2001:0db8:00aa:0001:ffff:1:2:3")).toBe(key);
        expect(auth.limitKeyOf("2001:DB8:AA:1:abcd::")).toBe(key);
        expect(auth.limitKeyOf("2001:db8:aa:2::1")).not.toBe(key);
        expect(auth.limitKeyOf("2001:db8::1")).toBe("2001:db8:0:0::/64");
        expect(auth.limitKeyOf("::1")).toBe("0:0:0:0::/64");
        expect(auth.limitKeyOf("fe80::1%eth0")).toBe("fe80:0:0:0::/64");
    });
    it("leaves anything else alone", () => {
        expect(auth.limitKeyOf("unknown")).toBe("unknown");
    });
});

describe("the limiters use it", () => {
    it("admin lock: 10 wrong tries from different addresses of one /64 lock the /64", () => {
        vi.useFakeTimers();
        try {
            const tryAdmin = (ip: string, secret: string) => {
                let outcome: unknown = "pending";
                const res: any = { locals: {}, status(code: number) { outcome = code; return this; }, json() { return this; } };
                checkAdminWith(ip, secret, res, () => { outcome = "next"; });
                vi.advanceTimersByTime(1000);
                return outcome;
            };
            const checkAdminWith = (ip: string, secret: string, res: any, next: () => void) =>
                auth.checkAdmin({ ...req(ip), headers: { "x-admin-secret": secret } }, res, next);
            for (let i = 1; i <= 10; i++) tryAdmin(`2001:db8:bad:1::${i.toString(16)}`, "wrong");
            expect(tryAdmin("2001:db8:bad:1:ffff::9", "r".repeat(40))).toBe(429);
            expect(tryAdmin("2001:db8:bad:2::1", "r".repeat(40))).toBe("next");
        } finally {
            vi.useRealTimers();
        }
    });
    it("downloads: one /64 shares one budget", () => {
        // One fixed clock: 1 GB a day refills about 12 KB every millisecond.
        const now = Date.now();
        expect(downloads.takeDownload(req("2001:db8:d0:1::1"), 1024 ** 3, now)).toBe(0);
        expect(downloads.takeDownload(req("2001:db8:d0:1::2"), 1024 * 1024, now)).toBeGreaterThan(0);
        expect(downloads.takeDownload(req("2001:db8:d0:2::1"), 1024 * 1024, now)).toBe(0);
    });
    it("unknown files: one /64 shares one budget", () => {
        const now = Date.now();
        for (let i = 0; i < misses.MISS_CAPACITY; i++) misses.chargeMiss(req(`2001:db8:e0:1::${(i + 1).toString(16)}`), now);
        expect(misses.missWaitSeconds(req("2001:db8:e0:1::beef"), now)).toBeGreaterThan(0);
        expect(misses.missWaitSeconds(req("2001:db8:e0:2::1"), now)).toBe(0);
    });
});
