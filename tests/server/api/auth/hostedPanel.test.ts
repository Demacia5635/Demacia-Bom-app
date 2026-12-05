/**
 * Chrome's hosted panel (plan A1 + C): it runs on the website's origin, so a
 * Bearer session is what lets it use the extension's routes. Checked in the
 * strictest setting (production origins, EXTENSION_SIGNIN=required): every
 * route the extension panel calls answers 401 without a session, and passes
 * the access check (with CORS for the panel's origin) with one. The handlers
 * run against stubs; only "not refused for access" is checked here.
 */
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { serverMongoose } from "../../helpers/testApp";

// Loading the whole app (mongoose, googleapis...) can take well over the
// default 10 s hook limit on a busy machine (several test runs at once).
vi.setConfig({ hookTimeout: 120_000, testTimeout: 60_000 });

const PANEL = "https://demacia5635.github.io";
const D = "0123456789abcdef01234567", W = "89abcdef0123456789abcdef", E = "fedcba9876543210fedcba98";
const KEY = `/d/${D}/wvmT/w/wvmI/${W}/e/${E}`;
const RECORD = `${D}_w_${W}_${E}_JHD`;
const PUBLISH = "11111111-2222-4333-8444-555555555555";
const FILE = "abcdefghijklmnop1234";

let server: Server;
let api = "";
let token = "";

beforeAll(async () => {
    process.env.NODE_ENV = "production";
    process.env.ALLOWED_ORIGINS = PANEL;
    process.env.EXTENSION_SIGNIN = "required";
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.ADMIN_EMAIL = "member@example.com";
    process.env.ALLOWED_EMAILS_FILES = "no-such-file.csv";
    const session = await import("../../../../server/services/auth/session");
    token = session.createSession({ email: "member@example.com", name: "M", role: "admin", client: "extension" }).token;

    // Database and Drive stubs: answer at once, nothing stored.
    const none = () => ({ lean: async () => null, sort: () => ({ lean: async () => null }) });
    const list = () => ({ lean: async () => [], sort: () => ({ lean: async () => [] }) });
    for (const path of ["../../../../server/models/Part", "../../../../server/models/Bom", "../../../../server/models/WorkOrder"]) {
        const model = (await import(path)).default as any;
        model.findOne = none; model.find = list; model.findOneAndDelete = none;
        model.findOneAndUpdate = (_q: unknown, update: any) => ({ lean: async () => ({ id: "x", ...(update?.$set ?? {}) }) });
        model.exists = async () => null;
    }
    for (const path of ["../../../../server/models/AuditEntry", "../../../../server/models/Event"]) ((await import(path)).default as any).create = async () => ({});
    ((await import("../../../../server/models/TelemetryEvent")).default as any).insertMany = async () => [];
    ((await import("../../../../server/models/UnsignedWrite")).default as any).bulkWrite = async () => ({});
    const { drive } = await import("../../../../server/services/drive/driveClient");
    Object.assign(drive as any, {
        isInTeamFolders: async () => true,
        uploadFile: async (p: any) => ({ id: FILE, name: p.fileName, mimeType: p.mimeType }),
        deleteFile: async () => {},
        listChildren: async () => [],
        listSubfolders: async () => [],
        createFolder: async () => "folder_0000000001",
        trashNow: async () => {},
        moveFileNow: async () => {},
    });

    const mongoose = await serverMongoose();
    const app = (await import("../../../../server/app")).default;
    Object.defineProperty(mongoose.connection, "readyState", { get: () => 1, configurable: true });
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    api = `http://127.0.0.1:${(server.address() as any).port}/api`;
});
afterAll(() => {
    server?.close();
    for (const name of ["NODE_ENV", "ALLOWED_ORIGINS", "EXTENSION_SIGNIN"]) delete process.env[name];
});

const json = (body: unknown) => ({ type: "application/json", body: JSON.stringify(body) });
/** Every route the extension's panel calls that needs more than open access. */
const ROUTES: { name: string; method: string; path: string; body?: { type: string; body: string } }[] = [
    { name: "save a BOM by record ID", method: "POST", path: `/db/bom/id/${RECORD}`, body: json({ name: "Robot" }) },
    { name: "save a BOM by Onshape key", method: "POST", path: `/db/bom${KEY}/b/JHD`, body: json({ name: "Robot" }) },
    { name: "save a part by record ID", method: "POST", path: `/db/part/id/${encodeURIComponent(`${D}_w_${W}_${E}_J/D`)}`, body: json({ name: "Plate" }) },
    { name: "delete a part", method: "DELETE", path: `/db/part/id/${RECORD}` },
    { name: "upload a file (staged)", method: "POST", path: `/drive/file/name/a.png/mime/${encodeURIComponent("image/png")}?staging=${PUBLISH}`, body: { type: "application/octet-stream", body: "png" } },
    { name: "upload a file", method: "POST", path: `/drive/file/name/a.stl/mime/${encodeURIComponent("model/stl")}`, body: { type: "application/octet-stream", body: "stl" } },
    { name: "delete a replaced file", method: "DELETE", path: `/drive/file/id/${FILE}` },
    { name: "stop a publish", method: "DELETE", path: `/drive/staging/${PUBLISH}` },
    { name: "finish a publish", method: "POST", path: `/drive/staging/${PUBLISH}/finish` },
    { name: "telemetry", method: "POST", path: "/telemetry/events", body: json({ events: [{ kind: "panel.open", at: new Date().toISOString() }] }) },
    { name: "renew the session", method: "POST", path: "/auth/refresh" },
];

const send = (route: (typeof ROUTES)[number], withToken: boolean) => fetch(api + route.path, {
    method: route.method,
    headers: {
        Origin: PANEL,
        "x-client-secret": "test-client-secret",
        ...(route.body ? { "Content-Type": route.body.type } : {}),
        ...(withToken ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(route.body ? { body: route.body.body } : {}),
});

describe("the hosted panel (website origin) on the extension's routes", () => {
    it.each(ROUTES)("$name: 401 without a session", async (route) => {
        const r = await send(route, false);
        expect(r.status).toBe(401);
        expect((await r.json()).code).toBe("SIGN_IN_REQUIRED");
        // CORS lets the panel read the 401 (to show its sign-in screen).
        expect(r.headers.get("access-control-allow-origin")).toBe(PANEL);
    });
    it.each(ROUTES)("$name: passes with a Bearer session", async (route) => {
        const r = await send(route, true);
        expect([401, 403]).not.toContain(r.status);
        expect(r.status).toBeLessThan(500);
        expect(r.headers.get("access-control-allow-origin")).toBe(PANEL);
    });
    it("the browser may send Authorization from the panel (preflight)", async () => {
        const r = await fetch(`${api}/db/part/id/${RECORD}`, {
            method: "OPTIONS",
            headers: { Origin: PANEL, "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "authorization,content-type,x-client-secret" },
        });
        expect(r.status).toBe(204);
        expect(r.headers.get("access-control-allow-headers")?.toLowerCase()).toContain("authorization");
    });
});
