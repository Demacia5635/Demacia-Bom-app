/**
 * Telemetry events may carry `shell`: the installed extension's version when
 * the hosted panel (6.1.x) sent the event, its `version` then being the
 * panel's. Optional, cut to 20 characters, left out when empty.
 */
import { mkdtempSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { serverMongoose } from "../helpers/testApp";

// Loading the whole app can take well over the default 10 s hook limit on a busy machine.
vi.setConfig({ hookTimeout: 120_000, testTimeout: 60_000 });

let server: Server;
let api = "";
let memberToken = "";
let inserted: unknown[] = [];

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    const emails = join(mkdtempSync(join(tmpdir(), "emails-")), "allowed.csv");
    writeFileSync(emails, ["email,name", "member@example.com,Member", ""].join("\n"));
    process.env.ALLOWED_EMAILS_FILE = emails;
    const session = await import("../../../server/services/auth/session");
    memberToken = session.createSession({ email: "member@example.com", name: "Member", role: "member", client: "extension" }).token;
    const TelemetryEvent = (await import("../../../server/models/TelemetryEvent")).default as any;
    TelemetryEvent.insertMany = async (docs: unknown[]) => {
        inserted = docs;
        return docs;
    };
    const mongoose = await serverMongoose();
    const app = (await import("../../../server/app")).default;
    Object.defineProperty(mongoose.connection, "readyState", { get: () => 1, configurable: true });
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    api = `http://127.0.0.1:${(server.address() as any).port}/api`;
});
afterAll(() => server?.close());

describe("telemetry shell", () => {
    it("stores shell when sent, cut to 20 characters; leaves it out otherwise", async () => {
        const events = [
            { action: "Refresh BOM", version: "6.1.1", shell: "6.0.0" },
            { action: "Refresh BOM", version: "6.1.1", shell: "x".repeat(30) },
            { action: "Refresh BOM", version: "6.0.0" },
            { action: "Refresh BOM", version: "6.0.0", shell: 6 },
            { action: "Refresh BOM", version: "6.0.0", shell: "" },
        ];
        const r = await fetch(`${api}/telemetry/events`, {
            method: "POST",
            headers: { "x-client-secret": "test-client-secret", "Content-Type": "application/json", Authorization: `Bearer ${memberToken}` },
            body: JSON.stringify({ events }),
        });
        expect(r.status).toBe(201);
        const saved = inserted as Record<string, unknown>[];
        expect(saved.map((e) => e.version)).toEqual(["6.1.1", "6.1.1", "6.0.0", "6.0.0", "6.0.0"]);
        expect(saved[0].shell).toBe("6.0.0");
        expect(saved[1].shell).toBe("x".repeat(20));
        for (const e of saved.slice(2)) expect(Object.hasOwn(e, "shell")).toBe(false);
    });
});
