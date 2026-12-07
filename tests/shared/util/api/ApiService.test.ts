import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiRequestError, fetchFromApi, setAuthHooks } from "../../../../shared/util/api/ApiService";

/** fetch answers once with this status and JSON body. */
function replyWith(status: number, body: unknown) {
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })));
}

async function errorOf(promise: Promise<unknown>): Promise<ApiRequestError> {
  try {
    await promise;
  } catch (err) {
    return err as ApiRequestError;
  }
  throw new Error("expected the request to fail");
}

describe("fetchFromApi errors", () => {
  beforeEach(() => vi.stubEnv("VITE_CLIENT_SECRET", "test-secret"));
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("carries the server's code, requestId and fields (QS6's error shape)", async () => {
    replyWith(409, { code: "CONFLICT", message: "Catalog number 5635-25-100 is already used", fields: { catalogNumber: "taken" }, requestId: "req-1" });
    const err = await errorOf(fetchFromApi("/db/part/id/p1", { method: "PUT", body: "{}" }));
    expect(err).toBeInstanceOf(ApiRequestError);
    expect(err.statusCode).toBe(409);
    expect(err.message).toBe("Catalog number 5635-25-100 is already used");
    expect(err.code).toBe("CONFLICT");
    expect(err.requestId).toBe("req-1");
    expect(err.fields).toEqual({ catalogNumber: "taken" });
  });

  it("works as before for an error reply without them (an older server)", async () => {
    replyWith(409, { message: "Edited elsewhere" });
    const err = await errorOf(fetchFromApi("/db/part/id/p1", { method: "PUT", body: "{}" }));
    expect(err.statusCode).toBe(409);
    expect(err.message).toBe("Edited elsewhere");
    expect(err.code).toBeUndefined();
    expect(err.requestId).toBeUndefined();
  });

  it("ignores values of the wrong type", async () => {
    replyWith(500, { code: 42, requestId: ["x"], fields: "nope", message: "Boom" });
    const err = await errorOf(fetchFromApi("/db/bom/all"));
    expect(err.code).toBeUndefined();
    expect(err.requestId).toBeUndefined();
    expect(err.fields).toBeUndefined();
    expect(err.message).toBe("Boom");
  });

  it("CATALOG_NUMBER_TAKEN: the other item is an assembly on the BOM routes, a part on the part routes", async () => {
    const conflictsWith = { id: "x1", name: "Gearbox", catalogNumber: "9901-2000" };
    replyWith(409, { code: "CATALOG_NUMBER_TAKEN", message: "Taken", conflictsWith });
    expect((await errorOf(fetchFromApi("/db/bom/id/b1", { method: "POST", body: "{}" }))).about).toEqual({ name: "Gearbox", catalogNumber: "9901-2000", kind: "bom" });
    replyWith(409, { code: "CATALOG_NUMBER_TAKEN", message: "Taken", conflictsWith });
    expect((await errorOf(fetchFromApi("/db/part/id/p1", { method: "POST", body: "{}" }))).about?.kind).toBe("part");
  });

  it("NAME_REQUIRED (the team's shared account): keeps the pending token for the sign-in only", async () => {
    replyWith(403, { code: "NAME_REQUIRED", message: "Who is it?", pendingToken: "pend-1", expiresAt: "2026-12-08T12:10:00Z" });
    const err = await errorOf(fetchFromApi("/auth/google", { method: "POST", body: "{}" }));
    expect(err.pendingPick).toEqual({ token: "pend-1", expiresAt: "2026-12-08T12:10:00Z" });
    expect(err.message).not.toContain("pend-1");
    replyWith(403, { code: "NOT_ALLOWED", message: "No", pendingToken: "pend-2" });
    expect((await errorOf(fetchFromApi("/auth/google", { method: "POST", body: "{}" }))).pendingPick).toBeUndefined();
  });

  it("TEXT_TOO_LONG: its max, when it's a positive number", async () => {
    replyWith(400, { code: "TEXT_TOO_LONG", message: "comments may be up to 2000 characters", max: 2000 });
    expect((await errorOf(fetchFromApi("/db/workOrder/id/w1", { method: "POST", body: "{}" }))).about?.max).toBe(2000);
    replyWith(400, { code: "TEXT_TOO_LONG", message: "too long", max: "2000" });
    expect((await errorOf(fetchFromApi("/db/workOrder/id/w1", { method: "POST", body: "{}" }))).about).toBeUndefined();
  });
});

describe("fetchFromApi: the server's newer refusals (security review L8, H4)", () => {
  beforeEach(() => vi.stubEnv("VITE_CLIENT_SECRET", "test-secret"));
  afterEach(() => {
    setAuthHooks(null);
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it("429 (too many reads without a session): the server's message, and nobody is signed out", async () => {
    const onSignInRequired = vi.fn();
    setAuthHooks({ getToken: () => null, onSignInRequired });
    replyWith(429, { message: "Too many requests in a short time. Try again in 12 s." });
    const err = await errorOf(fetchFromApi("/db/part/all"));
    expect(err.statusCode).toBe(429);
    expect(err.message).toBe("Too many requests in a short time. Try again in 12 s. Signing in removes this limit.");
    expect(onSignInRequired).not.toHaveBeenCalled();
  });

  it("401 NAME_REQUIRED (shared team account, no person picked): asks for a name, doesn't sign out", async () => {
    const onSignInRequired = vi.fn();
    const onNameRequired = vi.fn();
    setAuthHooks({ getToken: () => "tok", onSignInRequired, onNameRequired });
    replyWith(401, { code: "NAME_REQUIRED", message: "Pick who you are." });
    const err = await errorOf(fetchFromApi("/db/part/all"));
    expect(err.code).toBe("NAME_REQUIRED");
    expect(onNameRequired).toHaveBeenCalledTimes(1);
    expect(onSignInRequired).not.toHaveBeenCalled();
    // Without the hook: only the error.
    setAuthHooks({ getToken: () => "tok", onSignInRequired });
    replyWith(401, { code: "NAME_REQUIRED", message: "Pick who you are." });
    expect((await errorOf(fetchFromApi("/db/part/all"))).code).toBe("NAME_REQUIRED");
    expect(onSignInRequired).not.toHaveBeenCalled();
  });

  it("429 when signed in: no sign-in hint (the limit is only for visitors)", async () => {
    setAuthHooks({ getToken: () => "tok", onSignInRequired: () => undefined });
    replyWith(429, { message: "Too many requests in a short time. Try again in 12 s." });
    expect((await errorOf(fetchFromApi("/db/part/all"))).message).toBe("Too many requests in a short time. Try again in 12 s.");
  });

  it("429 outside the database reads (wrong admin secrets): no sign-in hint", async () => {
    replyWith(429, { message: "Too many wrong admin secrets." });
    expect((await errorOf(fetchFromApi("/admin/unlock", { method: "POST" }))).message).toBe("Too many wrong admin secrets.");
  });

  it("403 FILE_DELETE_NEEDS_SIGN_IN: the code and the server's message", async () => {
    replyWith(403, { code: "FILE_DELETE_NEEDS_SIGN_IN", message: "Sign in to delete this file." });
    const err = await errorOf(fetchFromApi("/drive/file/id/abc", { method: "DELETE" }));
    expect(err.statusCode).toBe(403);
    expect(err.code).toBe("FILE_DELETE_NEEDS_SIGN_IN");
    expect(err.message).toBe("Sign in to delete this file.");
  });
});
