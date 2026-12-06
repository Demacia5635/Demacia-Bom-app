/**
 * Security review L10: the server won't start with an ADMIN_SECRET shorter
 * than 16 characters (server/config.ts throws while loading); empty turns the
 * admin routes off, and 16 or more starts (under 32 only warns, in server.ts).
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const saved = { ...process.env };
afterEach(() => {
    process.env = { ...saved };
    vi.resetModules();
});

async function loadConfig(adminSecret: string | undefined) {
    vi.resetModules();
    process.env.CLIENT_SECRET = "test-client-secret";
    if (adminSecret === undefined) delete process.env.ADMIN_SECRET;
    else process.env.ADMIN_SECRET = adminSecret;
    return import("../../../server/config");
}

describe("ADMIN_SECRET length", () => {
    it("refuses one under 16 characters, saying why", async () => {
        await expect(loadConfig("x".repeat(15))).rejects.toThrow("ADMIN_SECRET is too short (15 characters): use at least 16");
    });
    it("starts with 16 or more", async () => {
        expect((await loadConfig("x".repeat(16))).ADMIN_SECRET).toHaveLength(16);
        expect((await loadConfig("x".repeat(40))).ADMIN_SECRET).toHaveLength(40);
    });
    it("starts without one (admin routes off)", async () => {
        expect((await loadConfig(undefined)).ADMIN_SECRET).toBe("");
        expect((await loadConfig("")).ADMIN_SECRET).toBe("");
    });
});
