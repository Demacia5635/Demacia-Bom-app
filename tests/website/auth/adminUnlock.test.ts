import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, String(v)),
    removeItem: (k: string) => void data.delete(k),
  };
}

const session = (role: "member" | "admin") => JSON.stringify({ token: "t", expiresAt: "2099-01-01T00:00:00Z", user: { email: "admin@example.com", name: "A", role } });

describe("adminSecretHeader", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.stubGlobal("window", Object.assign(new EventTarget(), { location: { hostname: "demacia5635.github.io" } }));
    vi.stubGlobal("localStorage", memoryStorage());
    vi.stubGlobal("sessionStorage", memoryStorage());
  });
  afterEach(() => vi.unstubAllGlobals());

  it("sends no secret for the admin account (the session is enough)", async () => {
    localStorage.setItem("bom-session", session("admin"));
    const { adminSecretHeader } = await import("../../../src/website/auth/adminUnlock");
    expect(adminSecretHeader("s3cret")).toEqual({});
  });

  it("sends the secret otherwise (the backup), and never an empty one", async () => {
    localStorage.setItem("bom-session", session("member"));
    const { adminSecretHeader } = await import("../../../src/website/auth/adminUnlock");
    expect(adminSecretHeader("s3cret")).toEqual({ "x-admin-secret": "s3cret" });
    expect(adminSecretHeader("")).toEqual({});
    expect(adminSecretHeader(null)).toEqual({});
  });

  it("works signed out too, with the secret", async () => {
    const { adminSecretHeader } = await import("../../../src/website/auth/adminUnlock");
    expect(adminSecretHeader("s3cret")).toEqual({ "x-admin-secret": "s3cret" });
  });
});
