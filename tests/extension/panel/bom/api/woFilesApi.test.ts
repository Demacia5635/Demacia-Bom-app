import { afterEach, describe, expect, it, vi } from "vitest";

// backendHost reads the page's address; telemetry listens for the page closing.
vi.stubGlobal("window", { location: { hostname: "demacia5635.github.io" } });
vi.stubEnv("VITE_CLIENT_SECRET", "test-secret"); // fetchFromApi refuses to send without one
(globalThis as { addEventListener?: unknown }).addEventListener ??= () => {};
const { woFilesApi, drawingsApi } = await import("../../../../../extension/panel/bom/api/woFilesApi");
const { isNothingPending } = await import("../../../../../extension/panel/bom/publish/woFiles");

const calls: { url: string; init: RequestInit }[] = [];
const reply = (status: number, body: unknown) =>
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
  });
afterEach(() => (calls.length = 0));

describe("Serv's work-order file routes (#40)", () => {
  it("sends the answers with the BOM; NOTHING_PENDING keeps the refused parts' IDs", async () => {
    reply(200, { files: {} });
    await woFilesApi.saveFileStates({ p1: "current" }, "bom-1");
    expect(calls[0].url).toMatch(/\/api\/db\/part\/files\/states$/);
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ states: { p1: "current" }, bomID: "bom-1" });

    reply(400, { code: "NOTHING_PENDING", message: "Nothing pending", partIDs: ["p1", 3] });
    const err = await woFilesApi.saveFileStates({ p1: "old" }, "bom-1").catch((e: unknown) => e);
    expect(isNothingPending(err)).toBe(true);
    expect(err).toMatchObject({ statusCode: 400, partIDs: ["p1"], message: "Nothing pending" });
  });

  it("lists pending files in the BOM's scope", async () => {
    reply(200, []);
    await woFilesApi.pendingFiles(["p1", "p2"], "bom-1");
    expect(calls[0].url).toMatch(/\/api\/db\/part\/files\/pending$/);
    expect(JSON.parse(String(calls[0].init.body))).toEqual({ partIDs: ["p1", "p2"], bomID: "bom-1" });
  });

  it("saves a drawing as the PDF itself, the tab in the query (no link: the server builds it)", async () => {
    reply(201, { id: "f" });
    const mv = "a".repeat(24);
    await drawingsApi.saveDrawing("p/1", new Blob(["%PDF"]), { elementId: "e".repeat(24), microversion: mv, tabName: "Drawing 1" });
    const url = new URL(calls[0].url);
    expect(url.pathname).toMatch(/\/api\/db\/part\/drawing$/);
    expect(Object.fromEntries(url.searchParams)).toEqual({ partID: "p/1", eid: "e".repeat(24), mv, tabName: "Drawing 1" });
    expect((calls[0].init.headers as Record<string, string>)["Content-Type"]).toBe("application/octet-stream");
  });
});
