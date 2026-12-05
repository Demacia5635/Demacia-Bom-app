/**
 * Security review L1: wrong admin secrets lock only the IP that sent them
 * (10 in 15 minutes); the overall net (1,000) locks only IPs that guessed
 * wrong themselves, so others' guesses never lock the admin out.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// Loading the server's modules (mongoose...) can take well over the default
// 10 s hook limit on a busy machine (several test runs at once).
vi.setConfig({ hookTimeout: 120_000, testTimeout: 60_000 });

const RIGHT = "r".repeat(40);
let checkAdmin: typeof import("../../../../server/middleware/auth").checkAdmin;

beforeAll(async () => {
    vi.useFakeTimers();
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.ADMIN_SECRET = RIGHT;
    ((await import("../../../../server/models/Event")).default as any).create = async () => ({});
    ({ checkAdmin } = await import("../../../../server/middleware/auth"));
});
afterAll(() => vi.useRealTimers());

/** "next" when let in, else the status (429 now, or 404 after the delay). */
function tryAdmin(ip: string, secret: string): string | number {
    let outcome: string | number = "pending";
    const res: any = { locals: {}, statusCode: 0, status(code: number) { this.statusCode = code; outcome = code; return this; }, json() { return this; }, setHeader() {} };
    const req: any = { ip, socket: {}, method: "GET", originalUrl: "/api/admin/status", headers: { "x-admin-secret": secret } };
    checkAdmin(req, res, () => { outcome = "next"; });
    vi.advanceTimersByTime(1000);
    return outcome;
}

describe("admin secret lock", () => {
    it("10 wrong tries lock that IP only", () => {
        for (let i = 0; i < 10; i++) expect(tryAdmin("1.1.1.1", "wrong")).toBe(404);
        expect(tryAdmin("1.1.1.1", RIGHT)).toBe(429);
        expect(tryAdmin("2.2.2.2", RIGHT)).toBe("next");
    });
    it("past 1,000 wrong tries overall, IPs that guessed wrong are locked, others aren't", () => {
        for (let i = 0; i < 1000; i++) tryAdmin(`10.0.${Math.floor(i / 250)}.${i % 250}`, "wrong");
        // The last guesser (each try above took 1 s of the fake clock).
        expect(tryAdmin("10.0.3.249", RIGHT)).toBe(429);
        expect(tryAdmin("3.3.3.3", RIGHT)).toBe("next");
    });
    it("the lock ends 15 minutes after the last try", () => {
        vi.advanceTimersByTime(15 * 60 * 1000 + 1000);
        expect(tryAdmin("1.1.1.1", RIGHT)).toBe("next");
    });
});
