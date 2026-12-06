/**
 * ADMIN_NAME: who the website's and the extension's unexpected-error message
 * says to send a screenshot to. Optional plain text, at most 50 characters;
 * GET /api gives it as adminName, and leaves it out when not set so the
 * clients say "the team's admin".
 */
import type { Server } from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";
import { serverMongoose } from "../helpers/testApp";

// Loading the whole app can take well over the default 10 s limit on a busy machine.
vi.setConfig({ testTimeout: 120_000 });

const saved = { ...process.env };
let server: Server | undefined;
afterEach(() => {
    server?.close();
    server = undefined;
    process.env = { ...saved };
    vi.resetModules();
});

function setAdminName(value: string | undefined) {
    vi.resetModules();
    process.env.CLIENT_SECRET = "test-client-secret";
    if (value === undefined) delete process.env.ADMIN_NAME;
    else process.env.ADMIN_NAME = value;
}

async function loadConfig(value: string | undefined) {
    setAdminName(value);
    return import("../../../server/config");
}

/** GET /api (public) from a fresh app with this ADMIN_NAME. */
async function getApi(value: string | undefined): Promise<Record<string, unknown>> {
    setAdminName(value);
    // mongoose outlives vi.resetModules(): forget the models a previous load compiled.
    (await serverMongoose()).deleteModel(/.+/);
    const app = (await import("../../../server/app")).default;
    server = app.listen(0);
    await new Promise((resolve) => server!.once("listening", resolve));
    const r = await fetch(`http://127.0.0.1:${(server.address() as any).port}/api`);
    expect(r.status).toBe(200);
    return r.json();
}

describe("ADMIN_NAME", () => {
    it("is trimmed, with inner spaces collapsed", async () => {
        expect((await loadConfig("  Eyal  ")).ADMIN_NAME).toBe("Eyal");
        expect((await loadConfig("Eyal   Bar")).ADMIN_NAME).toBe("Eyal Bar");
        expect((await loadConfig("x".repeat(50))).ADMIN_NAME).toHaveLength(50);
    });
    it("is optional: \"\" when not set or blank", async () => {
        expect((await loadConfig(undefined)).ADMIN_NAME).toBe("");
        expect((await loadConfig("   ")).ADMIN_NAME).toBe("");
    });
    it("refuses one over 50 characters or that isn't plain text, saying why", async () => {
        await expect(loadConfig("x".repeat(51))).rejects.toThrow("ADMIN_NAME is too long (51 characters): use at most 50");
        await expect(loadConfig("<b>Eyal</b>")).rejects.toThrow("ADMIN_NAME must be plain text");
        await expect(loadConfig("Eyal\u0000")).rejects.toThrow("ADMIN_NAME must be plain text");
    });
});

describe("GET /api adminName", () => {
    it("gives it when set", async () => {
        expect(await getApi(" Eyal ")).toMatchObject({ status: "online", adminName: "Eyal" });
    });
    it("leaves it out when not set", async () => {
        const body = await getApi(undefined);
        expect(body.status).toBe("online");
        expect(Object.hasOwn(body, "adminName")).toBe(false);
    });
});
