/**
 * The team's shared Google account (TEAM_SHARED_EMAIL): Google sign-in gives a
 * pending token (403 NAME_REQUIRED) that works nowhere but POST
 * /auth/shared/name; a first name from the team list turns it into that
 * member's session (always a plain member, 12 hours from the Google sign-in,
 * actedVia "shared account" on the audit log, events, telemetry and
 * suppressed parts). Runs the real app; Google and the database are stubbed.
 */
import { mkdtempSync, writeFileSync } from "node:fs";
import type { Server } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { serverMongoose } from "../../helpers/testApp";

// Loading the whole app can take well over the default 10 s hook limit on a busy machine.
vi.setConfig({ hookTimeout: 120_000, testTimeout: 60_000 });

type Rec = Record<string, any>;
const SHARED = "team@example.com";
const CSV = [
    "email,name",
    "noa.levi@example.com,Noa Levi",
    "noa.cohen@example.com,Noa Cohen",
    "dana@example.com,Dana Bar",
    "admin@example.com,Eyal Admin",
    `${SHARED},Team Account`,
    "twin1@example.com,Same Name",
    "twin2@example.com,Same Name",
    "yael@example.com,יעל כהן",
    "jose@example.com,José Ruiz",
    "blank@example.com,",
    "",
].join("\n");
const H = 60 * 60 * 1000;

let server: Server;
let api = "";
let session: typeof import("../../../../server/services/auth/session");
let shared: typeof import("../../../../server/services/auth/sharedAccount");
let emailsFile = "";
let events: Rec[] = [];
let audits: Rec[] = [];
let telemetry: Rec[] = [];
let suppressed: Rec[] = [];
/** Google ID tokens the stubbed verifier accepts: token -> its claims. */
const google = new Map<string, Rec>();
let tokenCount = 0;

/** A Google ID token for this email (verified), with this sub and nonce. */
function googleToken(email: string, extra: Rec = {}): string {
    const token = `google-token-${++tokenCount}`;
    google.set(token, { email, email_verified: true, sub: `sub-${email}`, name: "Google name", ...extra });
    return token;
}

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.GOOGLE_SIGNIN_CLIENT_ID = "web-client.apps.googleusercontent.com";
    process.env.ADMIN_EMAIL = "admin@example.com";
    process.env.TEAM_SHARED_EMAIL = ` ${SHARED.toUpperCase()} `;
    emailsFile = join(mkdtempSync(join(tmpdir(), "emails-")), "allowed.csv");
    writeFileSync(emailsFile, CSV);
    process.env.ALLOWED_EMAILS_FILE = emailsFile;

    // Google's verifier, in the copy the server loads.
    const requireFromServer = createRequire(new URL("../../../../server/app.ts", import.meta.url));
    const gal = await import(/* @vite-ignore */ pathToFileURL(requireFromServer.resolve("google-auth-library")).href);
    const OAuth2Client = gal.OAuth2Client ?? gal.default.OAuth2Client;
    OAuth2Client.prototype.verifyIdToken = async ({ idToken }: { idToken: string }) => {
        const claims = google.get(idToken);
        if (!claims) throw new Error("bad token");
        return { getPayload: () => claims };
    };

    session = await import("../../../../server/services/auth/session");
    shared = await import("../../../../server/services/auth/sharedAccount");
    ((await import("../../../../server/models/Event")).default as any).create = async (e: Rec) => { events.push(e); return e; };
    ((await import("../../../../server/models/AuditEntry")).default as any).create = async (e: Rec) => { audits.push(e); return e; };
    ((await import("../../../../server/models/TelemetryEvent")).default as any).insertMany = async (rows: Rec[]) => { telemetry.push(...rows); return rows; };
    ((await import("../../../../server/models/SuppressedPart")).default as any).updateOne = async (_q: Rec, update: Rec) => { suppressed.push(update); return {}; };
    const none = (): any => ({ lean: async () => [], sort: () => none(), limit: () => none() });
    let part: Rec | null = null;
    const Part = (await import("../../../../server/models/Part")).default as any;
    Part.findOne = () => ({ lean: async () => (part ? structuredClone(part) : null) });
    Part.find = none;
    Part.findOneAndUpdate = (_q: unknown, update: Rec) => {
        const created = !part;
        part = { ...(part ?? {}), ...update.$set };
        return { value: structuredClone(part), lastErrorObject: { updatedExisting: !created } };
    };
    const Bom = (await import("../../../../server/models/Bom")).default as any;
    Bom.find = none;
    Bom.findOne = () => ({ lean: async () => null });
    const WorkOrder = (await import("../../../../server/models/WorkOrder")).default as any;
    WorkOrder.find = none;
    WorkOrder.countDocuments = async () => 0;
    const mongoose = await serverMongoose();
    const app = (await import("../../../../server/app")).default;
    Object.defineProperty(mongoose.connection, "readyState", { get: () => 1, configurable: true });
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    api = `http://127.0.0.1:${(server.address() as any).port}/api`;
});
afterAll(() => server?.close());
beforeEach(() => {
    events = [];
    audits = [];
    telemetry = [];
    suppressed = [];
    shared.wrongNames.clear();
    shared.picks.clear();
});

const call = (path: string, init: { method?: string; token?: string; body?: unknown; headers?: Rec } = {}) =>
    fetch(api + path, {
        method: init.method ?? (init.body !== undefined ? "POST" : "GET"),
        headers: {
            "x-client-secret": "test-client-secret",
            "Content-Type": "application/json",
            ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
            ...init.headers,
        },
        ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
    });

/** A Google sign-in with the shared account: its pending token. */
async function pendingFor(client: "website" | "extension" = "website", nonce?: string): Promise<string> {
    const r = await call("/auth/google", { body: { credential: googleToken(SHARED), client, ...(nonce ? { nonce } : {}) } });
    expect(r.status).toBe(403);
    return (await r.json()).pendingToken;
}
const pick = (token: string, name: unknown, extra: Rec = {}) => call("/auth/shared/name", { token, body: { name, ...extra } });
/** A session picked on the shared account. */
async function pickedAs(name: string): Promise<{ token: string; expiresAt: string; user: Rec }> {
    const r = await pick(await pendingFor(), name);
    expect(r.status).toBe(200);
    return r.json();
}
/** A member's own (normal) sign-in. */
async function ownSession(email: string): Promise<string> {
    const r = await call("/auth/google", { body: { credential: googleToken(email) } });
    expect(r.status).toBe(200);
    return (await r.json()).token;
}

describe("signing in with the shared account", () => {
    it("gives a pending token: 403 NAME_REQUIRED, never a session", async () => {
        const r = await call("/auth/google", { body: { credential: googleToken(SHARED) } });
        expect(r.status).toBe(403);
        const body = await r.json();
        expect(body).toMatchObject({ code: "NAME_REQUIRED", message: expect.stringContaining("first name") });
        expect(body.pendingToken).toMatch(/^pending\./);
        expect(new Date(body.expiresAt).getTime() - Date.now()).toBeLessThanOrEqual(10 * 60 * 1000);
        expect(body.token).toBeUndefined();
        expect(session.readSession(body.pendingToken)).toBeNull();
    });
    it("other accounts sign in as before", async () => {
        const r = await call("/auth/google", { body: { credential: googleToken("dana@example.com") } });
        expect(r.status).toBe(200);
        expect((await r.json()).user).toMatchObject({ email: "dana@example.com", name: "Dana Bar", role: "member" });
    });
    it("the pending token works nowhere but the name pick", async () => {
        const token = await pendingFor();
        for (const [path, init] of [
            ["/auth/me", {}],
            ["/auth/refresh", { method: "POST" }],
            ["/db/workOrder/all", {}],
            ["/db/suppressed", { body: { documentID: "a".repeat(24), elementID: "b".repeat(24), partID: "JHD", suppressed: true } }],
            // An extension route: not the old unsigned rights either.
            ["/telemetry/events", { body: { events: [{ action: "x" }] } }],
        ] as const) {
            const r = await call(path, { token, ...init });
            expect(r.status).toBe(401);
            expect((await r.json()).code).toBe("NAME_REQUIRED");
        }
        expect(telemetry).toEqual([]);
        expect(suppressed).toEqual([]);
    });
});

describe("picking the name", () => {
    it("a unique first name, in any capitalization, gives that member's session", async () => {
        const r = await pick(await pendingFor(), "  dANA ");
        expect(r.status).toBe(200);
        const body = await r.json();
        expect(body.user).toEqual({ email: "dana@example.com", name: "Dana Bar", role: "member", client: "website", actedVia: "shared account" });
        const me = await (await call("/auth/me", { token: body.token })).json();
        expect(me.user).toEqual(body.user);
        expect(events).toEqual([expect.objectContaining({ kind: "auth.sharedPick", who: "Dana Bar", actedVia: "shared account", details: { client: "website" } })]);
    });
    it("lasts 12 hours from the Google sign-in", async () => {
        const before = Date.now();
        const { expiresAt } = await pickedAs("Dana");
        const end = new Date(expiresAt).getTime();
        expect(end).toBeGreaterThanOrEqual(before + 12 * H - 5000);
        expect(end).toBeLessThanOrEqual(Date.now() + 12 * H);
    });
    it("several with that first name: 409 with their full names; the full name picks", async () => {
        const token = await pendingFor();
        const r = await pick(token, "noa");
        expect(r.status).toBe(409);
        expect(await r.json()).toMatchObject({ code: "NAME_AMBIGUOUS", matches: ["Noa Cohen", "Noa Levi"] });
        const full = await pick(token, "noa   LEVI");
        expect(full.status).toBe(200);
        expect((await full.json()).user.email).toBe("noa.levi@example.com");
    });
    it("two rows with the same full name can't be told apart", async () => {
        for (const name of ["same", "Same Name"]) {
            const r = await pick(await pendingFor(), name);
            expect(r.status).toBe(409);
            const body = await r.json();
            expect(body.matches).toEqual(["Same Name"]);
            expect(body.message).toContain("Ask the team admin");
        }
    });
    it("Hebrew and accented names (NFC)", async () => {
        expect((await (await pick(await pendingFor(), "יעל")).json()).user.email).toBe("yael@example.com");
        expect((await (await pick(await pendingFor(), "José")).json()).user.email).toBe("jose@example.com");
    });
    it("no match: 400 NAME_NOT_FOUND; the shared account's own row and empty names are never picked", async () => {
        for (const name of ["Moshe", "Team", "Team Account", "blank"]) {
            const r = await pick(await pendingFor(), name);
            expect(r.status).toBe(400);
            expect((await r.json()).code).toBe("NAME_NOT_FOUND");
        }
    });
    it("bad input: 400 BAD_NAME", async () => {
        const token = await pendingFor();
        for (const name of ["", "   ", "x".repeat(61), "Da\u0000na", "Da\nna", "Da\tna", 5, null, ["Dana"]]) {
            const r = await pick(token, name);
            expect(r.status).toBe(400);
            expect((await r.json()).code).toBe("BAD_NAME");
        }
        expect((await pick(token, "x".repeat(60))).status).toBe(400); // NAME_NOT_FOUND: 60 is allowed
    });
    it("the admin's own row gives a plain member, never admin", async () => {
        const { token, user } = await pickedAs("eyal");
        expect(user).toMatchObject({ email: "admin@example.com", role: "member" });
        expect(session.readSession(token)?.role).toBe("member");
        const r = await call("/admin/status", { token });
        expect(r.status).toBe(403);
        expect((await r.json()).code).toBe("ADMIN_ONLY");
    });
    it("a pending token picks once", async () => {
        const token = await pendingFor();
        expect((await pick(token, "Dana")).status).toBe(200);
        const again = await pick(token, "Noa Levi");
        expect(again.status).toBe(401);
        expect((await again.json()).code).toBe("SIGN_IN_REQUIRED");
    });
    it("without a token: 401; with a member's own session: 403 NOT_SHARED_ACCOUNT", async () => {
        expect((await call("/auth/shared/name", { body: { name: "Dana" } })).status).toBe(401);
        const r = await pick(await ownSession("dana@example.com"), "Noa Levi");
        expect(r.status).toBe(403);
        expect((await r.json()).code).toBe("NOT_SHARED_ACCOUNT");
    });
    it("a pending token expires after 10 minutes", async () => {
        // Made 10 minutes ago (no fake clock here: the write limiter would see time go back).
        const { token } = shared.createPending({ sub: `sub-${SHARED}`, client: "website" }, Date.now() - 10 * 60 * 1000 - 1000);
        expect(shared.readPending(token)).toBeNull();
        expect((await pick(token, "Dana")).status).toBe(401);
        const fresh = shared.createPending({ sub: `sub-${SHARED}`, client: "website" }, Date.now() - 9 * 60 * 1000);
        expect((await pick(fresh.token, "Dana")).status).toBe(200);
    });
});

describe("switching person and renewing", () => {
    it("switch with the name only, keeping the sign-in's end; logged from -> to", async () => {
        const first = await pickedAs("Dana");
        events = [];
        const r = await pick(first.token, "Noa Cohen");
        expect(r.status).toBe(200);
        const second = await r.json();
        expect(second.user).toMatchObject({ email: "noa.cohen@example.com", actedVia: "shared account" });
        expect(second.expiresAt).toBe(first.expiresAt);
        expect(events).toEqual([expect.objectContaining({
            kind: "auth.sharedSwitch", who: "Noa Cohen", actedVia: "shared account",
            details: { from: "Dana Bar", to: "Noa Cohen", client: "website" },
        })]);
    });
    it("refresh never extends a shared session; a member's own still gets 30 days", async () => {
        const { token, expiresAt } = await pickedAs("Dana");
        const r = await call("/auth/refresh", { method: "POST", token });
        expect(r.status).toBe(200);
        const body = await r.json();
        expect(body.expiresAt).toBe(expiresAt);
        expect(body.user).toMatchObject({ email: "dana@example.com", actedVia: "shared account" });
        const own = await (await call("/auth/refresh", { method: "POST", token: await ownSession("dana@example.com") })).json();
        expect(new Date(own.expiresAt).getTime() - Date.now()).toBeGreaterThan(29 * 24 * H);
        expect(own.user.actedVia).toBeUndefined();
    });
    it("ends 12 hours after the Google sign-in", async () => {
        const base = { email: "dana@example.com", name: "Dana Bar", role: "member" as const, client: "website" as const };
        const old = session.createSession({ ...base, shared: { authAt: Date.now() - 12 * H - 1000, sid: "old", sub: `sub-${SHARED}` } }).token;
        expect((await call("/auth/me", { token: old })).status).toBe(401);
        expect((await pick(old, "Noa Levi")).status).toBe(401);
        const recent = session.createSession({ ...base, shared: { authAt: Date.now() - 11 * H, sid: "recent", sub: `sub-${SHARED}` } }).token;
        expect((await call("/auth/me", { token: recent })).status).toBe(200);
    });
});

describe("the extension", () => {
    const NONCE = "shared_nonce_abcdefghijkl";
    it("its pick needs the sign-in's nonce; the nonce signs in once", async () => {
        const credential = googleToken(SHARED, { nonce: NONCE });
        const r = await call("/auth/google", { body: { credential, client: "extension", nonce: NONCE } });
        expect(r.status).toBe(403);
        const { pendingToken } = await r.json();
        // The same Google token and nonce again: refused.
        const replay = await call("/auth/google", { body: { credential, client: "extension", nonce: NONCE } });
        expect(replay.status).toBe(401);
        expect((await pick(pendingToken, "Dana")).status).toBe(401);
        expect((await pick(pendingToken, "Dana", { nonce: "another_nonce_abcdefgh" })).status).toBe(401);
        const ok = await pick(pendingToken, "Dana", { nonce: NONCE });
        expect(ok.status).toBe(200);
        const body = await ok.json();
        expect(body.user).toMatchObject({ email: "dana@example.com", client: "extension", actedVia: "shared account" });
    });
});

describe("it counts as the member, marked actedVia", () => {
    it("the audit log: who is the member, actedVia set", async () => {
        const { token } = await pickedAs("Dana");
        const id = `${"a".repeat(24)}_w_${"b".repeat(24)}_${"c".repeat(24)}_JHD`;
        const r = await call(`/db/part/id/${id}`, { token, body: { name: "Plate" } });
        expect(r.status).toBe(201);
        await vi.waitFor(() => expect(audits.length).toBeGreaterThan(0));
        expect(audits[0]).toMatchObject({ who: "Dana Bar", actedVia: "shared account", collection: "part" });
        audits = [];
        const own = await call(`/db/part/id/${id}`, { token: await ownSession("dana@example.com"), body: { name: "Plate 2" } });
        expect(own.status).toBe(200);
        await vi.waitFor(() => expect(audits.length).toBeGreaterThan(0));
        expect(audits[0].who).toBe("Dana Bar");
        expect(audits[0].actedVia).toBeUndefined();
    });
    it("telemetry: user is the picked name, whatever the client sent", async () => {
        const { token } = await pickedAs("Dana");
        expect((await call("/telemetry/events", { token, body: { events: [{ action: "Refresh BOM", user: "Team Onshape" }] } })).status).toBe(201);
        expect(telemetry[0]).toMatchObject({ user: "Dana Bar", actedVia: "shared account" });
        telemetry = [];
        await call("/telemetry/events", { token: await ownSession("dana@example.com"), body: { events: [{ action: "Refresh BOM", user: "Dana Onshape" }] } });
        expect(telemetry[0].user).toBe("Dana Onshape");
        expect(telemetry[0].actedVia).toBeUndefined();
    });
    it("suppressed parts: by is the picked name", async () => {
        const { token } = await pickedAs("Dana");
        const body = { documentID: "a".repeat(24), elementID: "b".repeat(24), partID: "JHD", suppressed: true, by: "Team Onshape" };
        expect((await call("/db/suppressed", { token, body })).status).toBe(200);
        expect(suppressed[0].$set).toMatchObject({ by: "Dana Bar", actedVia: "shared account" });
        await call("/db/suppressed", { token: await ownSession("dana@example.com"), body });
        expect(suppressed[1].$set.by).toBe("Team Onshape");
        expect(suppressed[1].$unset).toEqual({ actedVia: "" });
    });
});

describe("limits", () => {
    it("10 wrong names per sign-in, then 429 even for a right one", async () => {
        const token = await pendingFor();
        for (let i = 0; i < 10; i++) expect((await pick(token, `Nobody${i}`)).status).toBe(400);
        const r = await pick(token, "Dana");
        expect(r.status).toBe(429);
        expect((await r.json()).code).toBe("TOO_MANY_TRIES");
        expect(Number(r.headers.get("Retry-After"))).toBeGreaterThan(0);
    });
    it("30 picks or switches an hour per account", async () => {
        const { token } = await pickedAs("Dana");
        for (let i = 0; i < 29; i++) expect((await pick(token, i % 2 ? "Dana" : "Noa Levi")).status).toBe(200);
        expect((await pick(token, "Dana")).status).toBe(429);
    });
});
