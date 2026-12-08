import { afterEach, describe, expect, it, vi } from "vitest";

const fetchFromApi = vi.fn();
vi.mock("../../../../../shared/util/api/ApiService", async (orig) => ({
  ...(await orig<object>()),
  fetchFromApi: (...args: unknown[]) => fetchFromApi(...args),
}));

// Onshape isn't called here (and its telemetry needs a page).
vi.mock("../../../../../extension/panel/onshape/onshapeDirect", () => ({}));

const { getMirrorAnswers, setMirrorAnswer } = await import("../../../../../extension/panel/bom/api/bomApi");

afterEach(() => fetchFromApi.mockReset());

const assembly = { documentID: "a".repeat(24), elementID: "b".repeat(24), config: "" };

describe("mirror answers (Serv's /api/db/mirror-answers)", () => {
  it("GET: asks for the assembly and keeps the answers in the server's shape", async () => {
    fetchFromApi.mockResolvedValueOnce({
      answers: [
        { kind: "part", mirrored: "m", original: "o", same: true, by: "", at: "2026-12-08T20:00:00.000Z" },
        { kind: "kit", mirrored: "m1,m2", original: "k", same: false, by: "Dana", at: "2026-12-08T20:01:00.000Z" },
        { kind: "other", mirrored: "x", original: "y", same: true },
      ],
    });
    const answers = await getMirrorAnswers(assembly);
    expect(fetchFromApi.mock.calls[0][0]).toBe(`/db/mirror-answers?documentID=${"a".repeat(24)}&elementID=${"b".repeat(24)}&config=`);
    expect(answers?.map((a) => [a.kind, a.same])).toEqual([
      ["part", true],
      ["kit", false],
    ]);
  });

  it("GET: none is [], a failure (no route, 401, offline) is null: nothing is asked", async () => {
    fetchFromApi.mockResolvedValueOnce({ answers: [] });
    expect(await getMirrorAnswers(assembly)).toEqual([]);
    fetchFromApi.mockRejectedValueOnce(Object.assign(new Error("Not found"), { status: 404 }));
    expect(await getMirrorAnswers(assembly)).toBeNull();
  });

  it("POST: sends config every time, `by` only when known; a 400 reaches the caller", async () => {
    fetchFromApi.mockResolvedValueOnce({ ok: true });
    await setMirrorAnswer(assembly, { kind: "part", mirrored: "m", original: "o", same: false }, "Dana");
    const [endpoint, init] = fetchFromApi.mock.calls[0];
    expect(endpoint).toBe("/db/mirror-answers");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ ...assembly, kind: "part", mirrored: "m", original: "o", same: false, by: "Dana" });

    fetchFromApi.mockResolvedValueOnce({ ok: true });
    await setMirrorAnswer(assembly, { kind: "kit", mirrored: "m", original: "o", same: null });
    expect(JSON.parse(fetchFromApi.mock.calls[1][1].body)).toEqual({ ...assembly, kind: "kit", mirrored: "m", original: "o", same: null });

    fetchFromApi.mockRejectedValueOnce(Object.assign(new Error("Bad request"), { status: 400, code: "BAD_REQUEST" }));
    await expect(setMirrorAnswer(assembly, { kind: "part", mirrored: "m", original: "o", same: true })).rejects.toThrow("Bad request");
  });
});
