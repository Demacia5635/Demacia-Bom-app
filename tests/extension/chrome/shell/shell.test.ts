import { describe, expect, it } from "vitest";

// googleSession reaches backendHost, which reads the page's address.
(globalThis as { window?: unknown }).window ??= { location: { hostname: "x" } };
const { googleAuthUrl, idTokenFromRedirect, isValid, needsRefresh, newNonce } = await import("../../../../extension/common/googleSession");
const { parseShellOptions } = await import("../../../../extension/chrome/shell/shellOptions");

const DAY = 24 * 60 * 60 * 1000;

describe("the extension's Google session", () => {
  it("asks Google for an ID token with this sign-in's nonce", () => {
    const url = new URL(googleAuthUrl("client-1", "https://ijejpoheiljnajdnanepbkhiegidelkl.chromiumapp.org/", "n0nce"));
    expect(url.origin + url.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    const params: Record<string, string | null> = {};
    url.searchParams.forEach((value, key) => (params[key] = value));
    expect(params).toEqual({
      client_id: "client-1",
      response_type: "id_token",
      redirect_uri: "https://ijejpoheiljnajdnanepbkhiegidelkl.chromiumapp.org/",
      scope: "openid email profile",
      nonce: "n0nce",
      prompt: "select_account",
    });
  });

  it("reads the ID token from Google's redirect", () => {
    expect(idTokenFromRedirect("https://x.chromiumapp.org/#id_token=abc.def.ghi&authuser=0")).toBe("abc.def.ghi");
    expect(idTokenFromRedirect("https://x.chromiumapp.org/#error=access_denied")).toBeNull();
    expect(idTokenFromRedirect(undefined)).toBeNull();
  });

  it("makes a fresh nonce the server accepts (16-128 of A-Z a-z 0-9 _ -)", () => {
    const a = newNonce();
    expect(a).toMatch(/^[A-Za-z0-9_-]{16,128}$/);
    expect(newNonce()).not.toBe(a);
  });

  it("knows a valid session and when to renew it (fewer than 15 days left)", () => {
    const now = Date.parse("2026-12-01T12:00:00Z");
    const session = (days: number) => ({ token: "t", expiresAt: new Date(now + days * DAY).toISOString(), user: { email: "a@b.c" } });
    expect(isValid(session(30), now)).toBe(true);
    expect(isValid(session(-1), now)).toBe(false);
    expect(isValid(null, now)).toBe(false);
    expect(needsRefresh(session(20), now)).toBe(false);
    expect(needsRefresh(session(10), now)).toBe(true);
  });
});

describe("the shell's options from the website", () => {
  it("keeps only what the shell understands, else assemblies only", () => {
    expect(parseShellOptions({ buttonOn: ["assembly", "partstudio"] })).toEqual({ buttonOn: ["assembly", "partstudio"] });
    expect(parseShellOptions({ buttonOn: ["drawing", 3] })).toEqual({ buttonOn: ["assembly"] });
    expect(parseShellOptions(null)).toEqual({ buttonOn: ["assembly"] });
    expect(parseShellOptions({ buttonOn: "assembly" })).toEqual({ buttonOn: ["assembly"] });
  });
});
