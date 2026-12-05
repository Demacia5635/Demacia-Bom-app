/**
 * Sign-in for the website and the extension (plan C): the request checks,
 * the nonce, session tokens with their client, POST /auth/refresh, and that
 * a signed-in request from the website's origin passes the extension's routes
 * (the hosted panel). Runs the real app with the database stubbed.
 */
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { serverMongoose } from "../../helpers/testApp";

// Loading the whole app (mongoose, googleapis...) can take well over the
// default 10 s hook limit on a busy machine (several test runs at once).
vi.setConfig({ hookTimeout: 120_000, testTimeout: 60_000 });

const ADMIN = "admin@example.com";
let api = "";
let server: Server;
let auth: typeof import("../../../../server/controllers/auth/authController");
let session: typeof import("../../../../server/services/auth/session");

beforeAll(async () => {
    // config.ts reads these when it loads, so set them before importing anything.
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    process.env.GOOGLE_SIGNIN_CLIENT_ID = "web-client.apps.googleusercontent.com";
    process.env.ADMIN_EMAIL = ADMIN;
    process.env.ALLOWED_EMAILS_FILES = "no-such-file.csv";
    auth = await import("../../../../server/controllers/auth/authController");
    session = await import("../../../../server/services/auth/session");
    const mongoose = await serverMongoose();
    const TelemetryEvent = (await import("../../../../server/models/TelemetryEvent")).default as any;
    TelemetryEvent.insertMany = async () => [];
    const app = (await import("../../../../server/app")).default;
    Object.defineProperty(mongoose.connection, "readyState", { get: () => 1, configurable: true });
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    api = `http://127.0.0.1:${(server.address() as any).port}/api`;
});
afterAll(() => server?.close());

const call = (path: string, init: { method?: string; token?: string; origin?: string; body?: unknown } = {}) =>
    fetch(api + path, {
        method: init.method ?? "GET",
        headers: {
            "x-client-secret": "test-client-secret",
            "Content-Type": "application/json",
            ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
            ...(init.origin ? { Origin: init.origin } : {}),
        },
        ...(init.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
    });

const NONCE = "n0nce_abcdefghijklmnop";

describe("signInRequestProblem", () => {
    it("accepts the website's request (no client, no nonce)", () => expect(auth.signInRequestProblem({ credential: "x" })).toBeNull());
    it("accepts the extension's request with a nonce", () => expect(auth.signInRequestProblem({ credential: "x", client: "extension", nonce: NONCE })).toBeNull());
    it("refuses the extension's request without a nonce", () => expect(auth.signInRequestProblem({ credential: "x", client: "extension" })?.fields).toEqual(["nonce"]));
    it("refuses an unknown client", () => expect(auth.signInRequestProblem({ credential: "x", client: "script" })?.fields).toEqual(["client"]));
    it("refuses a malformed nonce", () => {
        expect(auth.signInRequestProblem({ credential: "x", nonce: "short" })?.fields).toEqual(["nonce"]);
        expect(auth.signInRequestProblem({ credential: "x", nonce: { $ne: "" } })?.fields).toEqual(["nonce"]);
    });
    it("refuses a missing credential", () => expect(auth.signInRequestProblem({})?.fields).toEqual(["credential"]));
});

describe("idTokenAccepted", () => {
    const claims = { email: ADMIN, email_verified: true, nonce: NONCE };
    it("accepts a verified email with the same nonce", () => expect(auth.idTokenAccepted(claims, NONCE)).toBe(true));
    it("refuses a different nonce (a replayed token)", () => expect(auth.idTokenAccepted(claims, "other_nonce_abcdefgh")).toBe(false));
    it("refuses a token without a nonce when one was sent", () => expect(auth.idTokenAccepted({ email: ADMIN, email_verified: true }, NONCE)).toBe(false));
    it("ignores the nonce when none was sent (the website)", () => expect(auth.idTokenAccepted(claims, undefined)).toBe(true));
    it("refuses an unverified email", () => expect(auth.idTokenAccepted({ ...claims, email_verified: false }, NONCE)).toBe(false));
});

describe("session tokens", () => {
    it("keep the client", () => {
        const { token } = session.createSession({ email: ADMIN, name: "A", role: "admin", client: "extension" });
        expect(session.readSession(token)?.client).toBe("extension");
    });
    it("treat older tokens without a client as the website's", () => {
        const { token } = session.createSession({ email: ADMIN, name: "A", role: "admin" } as any);
        expect(session.readSession(token)?.client).toBe("website");
    });
    it("refuse a token for an email that isn't on the list", () => {
        const { token } = session.createSession({ email: "gone@example.com", name: "G", role: "member", client: "extension" });
        expect(session.readSession(token)).toBeNull();
    });
});

describe("POST /auth/google (request checks)", () => {
    it("400 for the extension without a nonce", async () => {
        const r = await call("/auth/google", { method: "POST", body: { credential: "x", client: "extension" } });
        expect(r.status).toBe(400);
    });
    it("401 for a credential Google wouldn't sign", async () => {
        const r = await call("/auth/google", { method: "POST", body: { credential: "not-a-jwt", client: "extension", nonce: NONCE } });
        expect(r.status).toBe(401);
        expect((await r.json()).code).toBe("BAD_CREDENTIAL");
    });
});

describe("POST /auth/refresh", () => {
    it("gives a fresh token for the same person and client", async () => {
        const { token, expiresAt } = session.createSession({ email: ADMIN, name: "A", role: "admin", client: "extension" });
        await new Promise((resolve) => setTimeout(resolve, 5));
        const r = await call("/auth/refresh", { method: "POST", token });
        expect(r.status).toBe(200);
        const body = await r.json();
        expect(body.token).not.toBe(token);
        expect(new Date(body.expiresAt).getTime()).toBeGreaterThan(new Date(expiresAt).getTime());
        expect(body.user).toMatchObject({ email: ADMIN, client: "extension" });
        expect(session.readSession(body.token)?.client).toBe("extension");
    });
    it("401 without a token", async () => {
        const r = await call("/auth/refresh", { method: "POST" });
        expect(r.status).toBe(401);
        expect((await r.json()).code).toBe("SIGN_IN_REQUIRED");
    });
    it("401 with a tampered token", async () => {
        const { token } = session.createSession({ email: ADMIN, name: "A", role: "admin", client: "extension" });
        const r = await call("/auth/refresh", { method: "POST", token: token.slice(0, -2) + "xx" });
        expect(r.status).toBe(401);
    });
});

describe("the hosted panel (website origin, signed in) on the extension's routes", () => {
    const WEBSITE = "http://localhost:5173";
    it("telemetry: 401 without a session, accepted with one", async () => {
        const event = { events: [{ kind: "panel.open", at: new Date().toISOString() }] };
        const without = await call("/telemetry/events", { method: "POST", origin: WEBSITE, body: event });
        expect(without.status).toBe(401);
        const { token } = session.createSession({ email: ADMIN, name: "A", role: "admin", client: "extension" });
        const withToken = await call("/telemetry/events", { method: "POST", origin: WEBSITE, token, body: event });
        expect(withToken.status).not.toBe(401);
        expect(withToken.status).toBeLessThan(300);
    });
});
