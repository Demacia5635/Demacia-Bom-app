/**
 * ISSUES_FOLDER_URL: the Google Drive folder where people put screenshots of
 * problems. Optional; only an https link on drive.google.com is used, anything
 * else is ignored (with a startup warning). GET /api gives it as
 * issuesFolderUrl, and leaves it out when it isn't used.
 */
import type { Server } from "node:http";
import { afterEach, describe, expect, it, vi } from "vitest";
import { serverMongoose } from "../helpers/testApp";

// Loading the whole app can take well over the default 10 s limit on a busy machine.
vi.setConfig({ testTimeout: 120_000 });

const FOLDER = "https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOpQrStUvWxYz012345";
const saved = { ...process.env };
let server: Server | undefined;
afterEach(() => {
    server?.close();
    server = undefined;
    process.env = { ...saved };
    vi.resetModules();
});

function setFolder(value: string | undefined) {
    vi.resetModules();
    process.env.CLIENT_SECRET = "test-client-secret";
    if (value === undefined) delete process.env.ISSUES_FOLDER_URL;
    else process.env.ISSUES_FOLDER_URL = value;
}

/** The checker, from a config that loads (CLIENT_SECRET set). */
async function loadChecker() {
    setFolder(undefined);
    return (await import("../../../server/config")).issuesFolderUrl;
}

/** GET /api (public) from a fresh app with this ISSUES_FOLDER_URL. */
async function getApi(value: string | undefined): Promise<Record<string, unknown>> {
    setFolder(value);
    // mongoose outlives vi.resetModules(): forget the models a previous load compiled.
    (await serverMongoose()).deleteModel(/.+/);
    const app = (await import("../../../server/app")).default;
    server = app.listen(0);
    await new Promise((resolve) => server!.once("listening", resolve));
    const r = await fetch(`http://127.0.0.1:${(server.address() as any).port}/api`);
    expect(r.status).toBe(200);
    return r.json();
}

describe("issuesFolderUrl", () => {
    it("takes an https drive.google.com link (trimmed)", async () => {
        const issuesFolderUrl = await loadChecker();
        expect(issuesFolderUrl(`  ${FOLDER}  `)).toEqual({ url: FOLDER });
        expect(issuesFolderUrl(`${FOLDER}?usp=sharing`)).toEqual({ url: `${FOLDER}?usp=sharing` });
    });
    it("not set: no link, no warning", async () => {
        const issuesFolderUrl = await loadChecker();
        expect(issuesFolderUrl(undefined)).toEqual({ url: "" });
        expect(issuesFolderUrl("   ")).toEqual({ url: "" });
    });
    it("ignores anything else, saying why", async () => {
        const issuesFolderUrl = await loadChecker();
        for (const [value, why] of [
            ["drive.google.com/drive/folders/x", "not a link"],
            ["http://drive.google.com/drive/folders/x", "not https"],
            ["javascript:alert(1)", "not https"],
            ["https://evil.example/drive.google.com", "not on drive.google.com"],
            ["https://drive.google.com.evil.example/x", "not on drive.google.com"],
            ["https://docs.google.com/document/d/x", "not on drive.google.com"],
            ["https://drive.google.com:8443/x", "not on drive.google.com"],
            ["https://me:pw@drive.google.com/x", "it has a user name or password"],
            [`${FOLDER}/${"x".repeat(500)}`, "longer than 500 characters"],
        ]) {
            const result = issuesFolderUrl(value);
            expect(result.url).toBe("");
            expect(result.problem).toBe(`ISSUES_FOLDER_URL ignored: ${why}. Use the folder's https://drive.google.com/... link.`);
        }
    });
});

describe("GET /api issuesFolderUrl", () => {
    it("gives it when set", async () => {
        expect(await getApi(FOLDER)).toMatchObject({ status: "online", issuesFolderUrl: FOLDER });
    });
    it("leaves it out when not set or ignored", async () => {
        for (const value of [undefined, "https://evil.example/x"]) {
            const body = await getApi(value);
            expect(body.status).toBe("online");
            expect(Object.hasOwn(body, "issuesFolderUrl")).toBe(false);
        }
    });
});
