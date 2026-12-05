import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** A small localStorage for the Node test environment. */
function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
  };
}

type Call = { url: string; headers: Record<string, string>; body?: string };
const calls: Call[] = [];

/** fetch answers each request with the next [status, body]. */
function replies(...answers: [number, unknown][]) {
  vi.stubGlobal("fetch", vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, headers: init.headers as Record<string, string>, body: init.body as string | undefined });
    const [status, body] = answers.shift() ?? [500, { message: "no reply" }];
    return new Response(JSON.stringify(body), { status });
  }));
}

const SESSION = { token: "tok-1", expiresAt: "2099-01-01T00:00:00Z", user: { email: "noa@example.com", name: "Noa Levi", role: "member" } };

describe("website sign-in (auth.ts)", () => {
  beforeEach(() => {
    calls.length = 0;
    vi.resetModules();
    vi.stubEnv("VITE_CLIENT_SECRET", "test");
    vi.stubGlobal("window", Object.assign(new EventTarget(), { location: { hostname: "demacia5635.github.io" } }));
    vi.stubGlobal("localStorage", memoryStorage());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("signs in with Google's token, then sends the server's token on every request", async () => {
    const auth = await import("../../../src/website/auth/auth");
    const { fetchFromApi } = await import("../../../src/util/ApiService");
    replies([200, SESSION], [200, []]);
    const result = await auth.signInWithGoogleCredential("google-id-token");
    expect(result).toEqual({ ok: true, user: SESSION.user });
    expect(calls[0].url).toMatch(/\/api\/auth\/google$/);
    expect(JSON.parse(calls[0].body!)).toEqual({ credential: "google-id-token" });
    expect(auth.getSession()?.token).toBe("tok-1");
    expect(JSON.parse(localStorage.getItem("bom-session")!).token).toBe("tok-1");

    await fetchFromApi("/db/bom/all");
    expect(calls[1].headers.Authorization).toBe("Bearer tok-1");
    expect(calls[1].headers["X-Updated-By"]).toBeUndefined();
  });

  it("stays signed out when the account isn't on the team list", async () => {
    const auth = await import("../../../src/website/auth/auth");
    replies([403, { code: "NOT_ALLOWED", message: "someone@example.com isn't on the team list", email: "someone@example.com" }]);
    const result = await auth.signInWithGoogleCredential("google-id-token");
    expect(result).toEqual({ ok: false, reason: "not-allowed", email: "someone@example.com" });
    expect(auth.getSession()).toBeNull();
  });

  it("drops the session when the server says sign-in is required (expired / removed)", async () => {
    localStorage.setItem("bom-session", JSON.stringify(SESSION));
    const auth = await import("../../../src/website/auth/auth");
    const { fetchFromApi } = await import("../../../src/util/ApiService");
    expect(auth.getSession()?.token).toBe("tok-1");
    replies([401, { code: "SIGN_IN_REQUIRED", message: "Sign in" }]);
    await expect(fetchFromApi("/db/workOrder/all")).rejects.toMatchObject({ statusCode: 401 });
    expect(auth.getSession()).toBeNull();
    expect(localStorage.getItem("bom-session")).toBeNull();
  });

  it("keeps the session on other refusals (a member on an admin route)", async () => {
    localStorage.setItem("bom-session", JSON.stringify(SESSION));
    const auth = await import("../../../src/website/auth/auth");
    const { fetchFromApi } = await import("../../../src/util/ApiService");
    replies([403, { code: "ADMIN_ONLY", message: "Admin only" }]);
    await expect(fetchFromApi("/admin/status")).rejects.toMatchObject({ statusCode: 403 });
    expect(auth.getSession()?.token).toBe("tok-1");
  });

  it("ignores an expired stored session, and signs out", async () => {
    localStorage.setItem("bom-session", JSON.stringify({ ...SESSION, expiresAt: "2000-01-01T00:00:00Z" }));
    const auth = await import("../../../src/website/auth/auth");
    expect(auth.getSession()).toBeNull();
    localStorage.setItem("bom-session", JSON.stringify(SESSION));
    vi.resetModules();
    const fresh = await import("../../../src/website/auth/auth");
    expect(fresh.getSession()).not.toBeNull();
    fresh.signOut();
    expect(fresh.getSession()).toBeNull();
  });
});
