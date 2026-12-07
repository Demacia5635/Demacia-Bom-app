/**
 * TEAM_SHARED_EMAIL and the SHARED_SESSIONS_SINCE kill switch (server/config.ts
 * reads them when it loads): the shared address can't be the admin's, a bad
 * date stops the server, and a shared session whose Google sign-in was before
 * SHARED_SESSIONS_SINCE no longer works.
 */
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const saved = { ...process.env };
afterEach(() => {
    process.env = { ...saved };
    vi.resetModules();
});

/** Fresh config for these variables; returns the team list file. */
function setEnv(env: Record<string, string | undefined>): string {
    vi.resetModules();
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.ADMIN_EMAIL = "admin@example.com";
    const emails = join(mkdtempSync(join(tmpdir(), "emails-")), "allowed.csv");
    writeFileSync(emails, "email,name\ndana@example.com,Dana Bar\n");
    process.env.ALLOWED_EMAILS_FILE = emails;
    for (const [key, value] of Object.entries(env)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
    }
    return emails;
}

describe("TEAM_SHARED_EMAIL", () => {
    it("is lower-cased and trimmed; unset is off", async () => {
        setEnv({ TEAM_SHARED_EMAIL: "  Team@Example.com " });
        expect((await import("../../../server/config")).TEAM_SHARED_EMAIL).toBe("team@example.com");
        setEnv({ TEAM_SHARED_EMAIL: undefined });
        expect((await import("../../../server/config")).TEAM_SHARED_EMAIL).toBe("");
    });
    it("can't be the admin's address or not an address", async () => {
        setEnv({ TEAM_SHARED_EMAIL: "ADMIN@example.com" });
        await expect(import("../../../server/config")).rejects.toThrow("TEAM_SHARED_EMAIL can't be ADMIN_EMAIL");
        setEnv({ TEAM_SHARED_EMAIL: "not an address" });
        await expect(import("../../../server/config")).rejects.toThrow("TEAM_SHARED_EMAIL must be an email address");
    });
});

describe("SHARED_SESSIONS_SINCE", () => {
    it("a bad date stops the server", async () => {
        setEnv({ TEAM_SHARED_EMAIL: "team@example.com", SHARED_SESSIONS_SINCE: "yesterday" });
        await expect(import("../../../server/config")).rejects.toThrow("SHARED_SESSIONS_SINCE must be a date and time");
    });
    it("ends shared sessions signed in before it; a member's own session goes on", async () => {
        setEnv({ TEAM_SHARED_EMAIL: "team@example.com", SHARED_SESSIONS_SINCE: new Date(Date.now() - 60_000).toISOString() });
        const session = await import("../../../server/services/auth/session");
        const base = { email: "dana@example.com", name: "Dana Bar", role: "member" as const, client: "website" as const };
        const before = session.createSession({ ...base, shared: { authAt: Date.now() - 120_000, sid: "s1", sub: "g1" } }).token;
        const after = session.createSession({ ...base, shared: { authAt: Date.now(), sid: "s2", sub: "g1" } }).token;
        expect(session.readSession(before)).toBeNull();
        expect(session.readSession(after)).toMatchObject({ email: "dana@example.com", actedVia: "shared account" });
        expect(session.readSession(session.createSession(base).token)?.actedVia).toBeUndefined();
    });
    it("without TEAM_SHARED_EMAIL no shared session works", async () => {
        setEnv({ TEAM_SHARED_EMAIL: undefined });
        const session = await import("../../../server/services/auth/session");
        const token = session.createSession({ email: "dana@example.com", name: "Dana Bar", role: "member", client: "website", shared: { authAt: Date.now(), sid: "s", sub: "g" } }).token;
        expect(session.readSession(token)).toBeNull();
    });
});

describe("the team list changes", () => {
    it("a member removed from the list: their shared session ends (the list is re-read every 5 minutes)", async () => {
        const emails = setEnv({ TEAM_SHARED_EMAIL: "team@example.com" });
        const session = await import("../../../server/services/auth/session");
        const token = session.createSession({ email: "dana@example.com", name: "Dana Bar", role: "member", client: "website", shared: { authAt: Date.now(), sid: "s", sub: "g" } }).token;
        expect(session.readSession(token)?.email).toBe("dana@example.com");
        writeFileSync(emails, ["email,name", "noa@example.com,Noa Levi", ""].join("\n"));
        vi.useFakeTimers({ toFake: ["Date"] });
        try {
            vi.setSystemTime(Date.now() + 6 * 60 * 1000);
            expect(session.readSession(token)).toBeNull();
        } finally {
            vi.useRealTimers();
        }
    });
});
