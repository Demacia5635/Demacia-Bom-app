import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The hosted panel: the shell holds the session (bridge session.refresh renews it).
const bridge = vi.hoisted(() => ({ refreshed: null as unknown, calls: [] as string[], sessionListener: null as ((s: unknown) => void) | null }));
vi.mock("../../../../extension/common/bridge/client", () => ({
  isHostedPanel: () => true,
  bridgeRequest: async (type: string) => {
    bridge.calls.push(type);
    return { session: bridge.refreshed };
  },
  onBridgeSession: (fn: (s: unknown) => void) => {
    bridge.sessionListener = fn;
  },
  BridgeRequestError: class extends Error {},
}));
vi.mock("../../../../extension/panel/telemetry/telemetry", () => ({ flushBeforeSignOut: () => {}, setTelemetrySession: () => {} }));

const { pickSharedName } = await import("../../../../extension/panel/signIn/sharedAccount");
const { adoptPickedSession, onGoogleSession } = await import("../../../../extension/panel/signIn/googleAuth");
const { authHeader } = await import("../../../../shared/util/api/ApiService");

const EXPIRES = "2026-12-08T22:00:00.000Z";
// As Serv's server sends them (52b33ba).
const pending = { token: "pending-token", expiresAt: EXPIRES, user: { email: "team@gmail.com", name: "", role: "member", client: "extension", namePending: true } };
const dana = { token: "dana-token", expiresAt: EXPIRES, user: { email: "dana@x.org", name: "Dana Levi", role: "member", actedVia: "shared account" } };

function reply(status: number, body: unknown) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } }));
}

beforeEach(() => {
  bridge.calls = [];
  bridge.refreshed = null;
});
afterEach(() => vi.unstubAllGlobals());

describe("pickSharedName: the server's answers (Serv's POST /api/auth/shared/name)", () => {
  it("sends the name with the current session, and gives the member's session", async () => {
    bridge.sessionListener?.(pending);
    const fetchMock = reply(200, dana);
    vi.stubGlobal("fetch", fetchMock);
    expect(await pickSharedName("Dana")).toEqual({ kind: "picked", session: dana });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/api\/auth\/shared\/name$/);
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ name: "Dana" });
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer pending-token");
  });

  it("several members: their full names; none, a bad name, too many tries, over, not set up, no answer", async () => {
    const cases: [number, unknown, unknown][] = [
      [409, { code: "NAME_AMBIGUOUS", matches: ["Dana Levi", "Dana Cohen", "Dana Levi"] }, { kind: "ambiguous", matches: ["Dana Levi", "Dana Cohen"] }],
      [400, { code: "NAME_NOT_FOUND", fields: ["name"] }, { kind: "not-found" }],
      [400, { code: "BAD_NAME" }, { kind: "bad-name" }],
      [429, { code: "TOO_MANY_TRIES" }, { kind: "too-many" }],
      [401, { code: "SIGN_IN_REQUIRED" }, { kind: "sign-in" }],
      [503, { message: "The team's shared account isn't set up on the server." }, { kind: "not-set-up" }],
      [503, { code: "PICK_NOT_SAVED" }, { kind: "not-saved" }],
      [403, { code: "NOT_SHARED_ACCOUNT" }, { kind: "sign-in" }],
      [503, { code: "DEPLOYING" }, { kind: "failed" }],
      [500, { code: "INTERNAL" }, { kind: "failed" }],
    ];
    for (const [status, body, expected] of cases) {
      vi.stubGlobal("fetch", reply(status, body));
      expect(await pickSharedName("Dana")).toEqual(expected);
    }
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    expect(await pickSharedName("Dana")).toEqual({ kind: "failed" });
  });
});

describe("adoptPickedSession: the member's session here, and the shell renewed to it", () => {
  it("uses the member's session at once, then asks the shell to renew (the server remembers the pick)", async () => {
    bridge.sessionListener?.(pending);
    bridge.refreshed = { ...dana, token: "dana-renewed" };
    const seen: unknown[] = [];
    const stop = onGoogleSession((s) => seen.push(s));
    await adoptPickedSession(dana);
    stop();
    expect(bridge.calls).toEqual(["session.refresh"]);
    expect(seen).toEqual([dana, bridge.refreshed]);
    expect(authHeader()).toEqual({ Authorization: "Bearer dana-renewed" });
  });

  it("an older name-pending renewal from the shell doesn't undo the pick", async () => {
    bridge.refreshed = pending; // the server hadn't recorded it yet
    await adoptPickedSession(dana);
    bridge.sessionListener?.(pending);
    expect(authHeader()).toEqual({ Authorization: "Bearer dana-token" });
  });

  it("the shell's renewal refused (the 12 hours are over): signed out", async () => {
    bridge.refreshed = null;
    await adoptPickedSession(dana);
    expect(authHeader()).toEqual({});
  });
});

describe("SharedNamePrompt (the screen)", () => {
  it("asks for a first name in plain words, in English and Hebrew", async () => {
    const { createElement } = await import("react");
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { default: SharedNamePrompt } = await import("../../../../extension/panel/signIn/SharedNamePrompt");
    const { setLanguage } = await import("../../../../extension/panel/i18n/language");
    const first = renderToStaticMarkup(createElement(SharedNamePrompt));
    expect(first).toContain("Who&#x27;s using the team account?");
    expect(first).toContain('maxLength="60"');
    expect(first).toContain("Use another account");
    expect(renderToStaticMarkup(createElement(SharedNamePrompt, { switching: true }))).toContain("Cancel");
    setLanguage("he");
    expect(renderToStaticMarkup(createElement(SharedNamePrompt))).toContain("מי משתמש בחשבון הקבוצה?");
    setLanguage("en");
  });
});
