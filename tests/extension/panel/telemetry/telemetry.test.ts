import { afterEach, describe, expect, it, vi } from "vitest";

// telemetry.ts listens for the page closing when it loads: give it a stand-in.
(globalThis as { addEventListener?: unknown }).addEventListener ??= () => {};
const { errorCodeOf, flush, flushBeforeSignOut, recordOnshapeCall, reportOperation, setTelemetryAccess, setTelemetrySession, withOperation } =
  await import("../../../../extension/panel/telemetry/telemetry");
// A member of Demacia's Onshape team (teamCheck.ts): usage is sent.
setTelemetryAccess("member");
const { ApiRequestError, setAuthHooks } = await import("../../../../shared/util/api/ApiService");
// The panel's Google session (googleAuth.ts): signed in as a@ unless a test changes it.
let token: string | null = "token-a";
setAuthHooks({ getToken: () => token, onSignInRequired: () => {} });
setTelemetrySession("a@team");

/** Every POST: its events, headers and keepalive. The reply's status is `replyStatus`. */
const requests: { events: Record<string, unknown>[]; headers: Record<string, string>; keepalive: boolean }[] = [];
let replyStatus = 200;
vi.stubGlobal("fetch", async (_url: string, init: { body: string; headers: Record<string, string>; keepalive: boolean }) => {
  requests.push({ events: JSON.parse(init.body).events, headers: init.headers, keepalive: init.keepalive });
  return { ok: replyStatus < 400, status: replyStatus };
});

describe("errorCodeOf", () => {
  it("uses the server's own code, else the HTTP status", () => {
    expect(errorCodeOf(new ApiRequestError("taken", 409, { code: "CATALOG_NUMBER_TAKEN" }))).toBe("CATALOG_NUMBER_TAKEN");
    expect(errorCodeOf(new ApiRequestError("boom", 500))).toBe("HTTP_500");
  });

  it("tells an unreachable server, Onshape, a replaced load and a bug apart", () => {
    expect(errorCodeOf(new ApiRequestError("Failed to fetch"))).toBe("SERVER_UNREACHABLE");
    expect(errorCodeOf({ message: "Network error occurred." })).toBe("SERVER_UNREACHABLE");
    expect(errorCodeOf({ source: "onshape", onshapeStatus: 403 })).toBe("ONSHAPE_403");
    expect(errorCodeOf({ source: "onshape", onshapeStatus: 0 })).toBe("ONSHAPE_UNREACHABLE");
    expect(errorCodeOf({ cancelled: true, message: "replaced" })).toBe("CANCELLED");
    expect(errorCodeOf(new TypeError("x is undefined"))).toBe("EXTENSION_ERROR");
  });
});

describe("withOperation events", () => {
  const sent: Record<string, unknown>[] = [];
  const collect = () => sent.push(...requests.splice(0).flatMap((r) => r.events));
  afterEach(() => {
    sent.length = 0;
    requests.length = 0;
  });

  it("records a failure the operation reported without throwing", async () => {
    await withOperation("Publish BOM", async () => {
      recordOnshapeCall("GET", "/api/assemblies/d/x/w/y/e/z/bom");
      reportOperation({ failed: true, errorCode: "NEWER_PUBLISHED", error: "Not published: …", items: 12 });
      return null;
    });
    await flush();
    collect();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ action: "Publish BOM", ok: false, errorCode: "NEWER_PUBLISHED", error: "Not published: …", items: 12, browser: "chrome" });
  });

  it("records items and problems on success, with no error code", async () => {
    await withOperation("Publish BOM", async () => {
      recordOnshapeCall("POST", "/api/metadata/d/x/w/y/e/z/p/JHD");
      reportOperation({ items: 5, problems: 1 });
      return true;
    });
    await flush();
    collect();
    expect(sent[0]).toMatchObject({ ok: true, items: 5, problems: 1 });
    expect(sent[0]).not.toHaveProperty("errorCode");
  });

  it("codes a thrown error", async () => {
    await expect(
      withOperation("Refresh BOM", async () => {
        throw new ApiRequestError("boom", 502);
      })
    ).rejects.toThrow("boom");
    await flush();
    collect();
    expect(sent[0]).toMatchObject({ action: "Refresh BOM", ok: false, error: "boom", errorCode: "HTTP_502" });
  });

  it("sends nothing for someone outside Demacia's Onshape team", async () => {
    setTelemetryAccess("blocked");
    await withOperation("Refresh BOM", async () => {
      recordOnshapeCall("GET", "/api/assemblies/d/x/w/y/e/z/bom");
      return true;
    });
    await flush();
    collect();
    expect(sent).toHaveLength(0);
    setTelemetryAccess("member");
  });
});

describe("usage is sent only with the panel's Google session", () => {
  const record = () =>
    withOperation("Refresh BOM", async () => {
      recordOnshapeCall("GET", "/api/assemblies/d/x/w/y/e/z/bom");
      return true;
    });
  afterEach(() => {
    vi.useRealTimers();
    requests.length = 0;
    replyStatus = 200;
    token = "token-a";
    setTelemetrySession("a@team");
    requests.length = 0;
  });

  it("signed out: no request and no retry timer; the next sign-in sends it signed", async () => {
    vi.useFakeTimers();
    token = null;
    setTelemetrySession(null);
    await record();
    await flush();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(requests).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
    token = "token-a";
    setTelemetrySession("a@team");
    await vi.advanceTimersByTimeAsync(0);
    expect(requests).toHaveLength(1);
    expect(requests[0].headers.Authorization).toBe("Bearer token-a");
  });

  it("a different account signing in drops what the previous one left", async () => {
    token = null;
    setTelemetrySession(null); // the server signed a@ out: kept
    await record();
    token = "token-b";
    setTelemetrySession("b@team");
    await flush();
    expect(requests).toHaveLength(0);
  });

  it("Sign out sends the queue once with the still-valid session, then nothing is left", async () => {
    await record();
    flushBeforeSignOut();
    token = null;
    setTelemetrySession(null);
    expect(requests).toHaveLength(1);
    expect(requests[0]).toMatchObject({ keepalive: true, headers: { Authorization: "Bearer token-a" } });
    token = "token-a";
    setTelemetrySession("a@team");
    await flush();
    expect(requests).toHaveLength(1);
  });

  it("a 401 reply isn't retried on a timer", async () => {
    vi.useFakeTimers();
    await flush(); // nothing waiting from earlier tests
    replyStatus = 401;
    await record(); // schedules the timed send
    await vi.advanceTimersByTimeAsync(15_000);
    expect(requests).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(120_000);
    expect(requests).toHaveLength(1);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("telemetry is in English whatever the panel shows", () => {
  afterEach(async () => {
    const { setLanguage } = await import("../../../../shared/i18n/language");
    setLanguage("en");
    requests.length = 0;
  });

  it("a Part Studio publish failure shown in Hebrew is recorded in English", async () => {
    const { setLanguage } = await import("../../../../shared/i18n/language");
    const { tPublish } = await import("../../../../extension/panel/i18n/texts/publish");
    const { lowerFirst } = await import("../../../../extension/panel/bom/publish/publishErrors");
    const make = () => tPublish("partFailed", { name: "Plate", step: lowerFirst(tPublish("stepTidy")), error: "boom" });
    const english = make();
    setLanguage("he");
    const hebrew = make();
    expect(hebrew).not.toBe(english);

    // Thrown (Publish part) and reported (Publish BOM): both arrive in English.
    await withOperation("Publish part", async () => {
      throw new Error(hebrew);
    }).catch(() => null);
    await withOperation("Publish BOM", async () => {
      reportOperation({ failed: true, errorCode: "STOPPED", error: hebrew });
      return null;
    });
    await flush();
    const events = requests.flatMap((r) => r.events);
    expect(events.map((e) => e.error)).toEqual([english, english]);
  });
});
