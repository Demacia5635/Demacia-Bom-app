import { afterEach, describe, expect, it, vi } from "vitest";

// Telemetry (reached through the imports) listens for the page closing: give it a stand-in.
(globalThis as { addEventListener?: unknown }).addEventListener ??= () => {};
const { applyToAll, choicesToSend, decideFiles, filesToTrash, fileText, partsLeft, statesFor } = await import("../../../../../extension/panel/bom/publish/woFiles");
const { exportChangedDrawings, findDrawingTab, resetDrawingExports } = await import("../../../../../extension/panel/bom/publish/drawings");
const { testRow } = await import("../rows/testRows");
import type AssemblyBomRow from "../../../../../extension/panel/bom/models/assemblyBomRow";

const pending = [
  { partID: "a", name: "Plate", catalogNumber: "2714-1001", files: [{ id: "f1", label: "G-code", name: "2714-1001 v2 Up to date.nc" }] },
  { partID: "b", name: "Axle", catalogNumber: "2714-1002", files: [{ id: "f2", name: "axle.nc" }, { id: "f3" }] },
];

describe("work-order file states (#40: no automatic states)", () => {
  it("every part needs an answer; Apply to all answers them all; only these parts' answers are sent", () => {
    expect(partsLeft(pending, {}).map((p) => p.partID)).toEqual(["a", "b"]);
    expect(partsLeft(pending, { a: "old" }).map((p) => p.partID)).toEqual(["b"]);
    expect(partsLeft(pending, { a: "old", b: "upToDate" as never }).map((p) => p.partID)).toEqual(["b"]);
    const all = applyToAll(pending, "obsolete");
    expect(all).toEqual({ a: "obsolete", b: "obsolete" });
    expect(partsLeft(pending, all)).toEqual([]);
    expect(choicesToSend(pending, { ...all, b: "current", other: "old" })).toEqual({ a: "obsolete", b: "current" });
    expect(pending.flatMap((p) => p.files.map(fileText))).toEqual(["G-code", "axle.nc", "f3"]);
  });

  it("counts the files Obsolete sends to the trash (the warning before Save), Apply to all included", () => {
    expect(filesToTrash(pending, {})).toBe(0);
    expect(filesToTrash(pending, { a: "old", b: "current" })).toBe(0);
    expect(filesToTrash(pending, { a: "obsolete", b: "old" })).toBe(1);
    expect(filesToTrash(pending, applyToAll(pending, "obsolete"))).toBe(3);
    expect(filesToTrash(pending, { x: "obsolete" })).toBe(0); // not a listed part
  });

  it("saves the answers with the BOM; a part with nothing pending any more: the list is read again without it, nothing lost", async () => {
    const saved: unknown[] = [];
    const api = (refuse: unknown, fresh = pending) => ({
      pendingFiles: vi.fn(async () => fresh),
      saveFileStates: vi.fn(async (choices: unknown, bomID: string) => {
        saved.push({ choices, bomID });
        if (refuse) throw refuse;
      }),
    });
    const ok = api(null);
    expect(await decideFiles(ok, pending, { a: "old", b: "current", x: "old" }, "bom-1")).toEqual({ done: true });
    expect(saved).toEqual([{ choices: { a: "old", b: "current" }, bomID: "bom-1" }]);
    expect(ok.pendingFiles).not.toHaveBeenCalled();

    const refused = api({ code: "NOTHING_PENDING", partIDs: ["a"] });
    expect(await decideFiles(refused, pending, { a: "old", b: "current" }, "bom-1")).toEqual({ done: false, pending: [pending[1]], reason: "nothingPending" });
    expect(refused.pendingFiles).toHaveBeenCalledWith(["a", "b"], "bom-1");

    const allGone = api({ code: "NOTHING_PENDING", partIDs: ["a", "b"] });
    expect(await decideFiles(allGone, pending, { a: "old", b: "current" }, "bom-1")).toEqual({ done: true });

    const down = api(Object.assign(new Error("HTTP 500"), { statusCode: 500 }));
    await expect(decideFiles(down, pending, { a: "old", b: "current" }, "bom-1")).rejects.toThrow("HTTP 500");
  });
});

describe("drawings can't be Obsolete (the user's rule, 2026-12-22)", () => {
  const drawingsOnly = { partID: "d", name: "Bracket", catalogNumber: "2714-1003", files: [{ id: "g1", kind: "drawing" }] };
  const mixed = { partID: "m", name: "Gear", catalogNumber: "2714-1004", files: [{ id: "g2", kind: "drawing" }, { id: "g3", kind: "gcode" }, { id: "g4", kind: "picture" }] };
  const list = [drawingsOnly, mixed];

  it("a part with only drawings is offered Up to date / Old; a mixed one all three", () => {
    expect(statesFor(drawingsOnly)).toEqual(["current", "old"]);
    expect(statesFor(mixed)).toEqual(["current", "old", "obsolete"]);
  });

  it("Apply to all Obsolete gives the drawings-only part Old; Obsolete there isn't an answer and isn't sent", () => {
    expect(applyToAll(list, "obsolete")).toEqual({ d: "old", m: "obsolete" });
    expect(partsLeft(list, { d: "obsolete", m: "old" }).map((p) => p.partID)).toEqual(["d"]);
    expect(choicesToSend(list, { d: "obsolete", m: "obsolete" })).toEqual({ m: "obsolete" });
  });

  it("the trash warning never counts drawings", () => {
    expect(filesToTrash(list, { d: "old", m: "obsolete" })).toBe(2);
    expect(filesToTrash(list, { d: "obsolete", m: "old" })).toBe(0);
  });

  it("the server's refusal (the list was out of date): read again, answers kept, a notice", async () => {
    const api = {
      pendingFiles: vi.fn(async () => list),
      saveFileStates: vi.fn(async () => {
        throw { code: "DRAWING_CANT_BE_OBSOLETE", partIDs: ["m"] };
      }),
    };
    expect(await decideFiles(api, list, { d: "old", m: "obsolete" }, "bom-1")).toEqual({ done: false, pending: list, reason: "drawingsOnly" });
    expect(api.pendingFiles).toHaveBeenCalledWith(["d", "m"], "bom-1");
  });
});

const MV1 = "1".repeat(24);
const MV2 = "2".repeat(24);

describe("drawings (#40)", () => {
  const tabs = [
    { id: "e1", name: "Part Studio 1", elementType: "PARTSTUDIO" },
    { id: "d1", name: "2714-1001 plate drawing", elementType: "DRAWING", microversionId: MV1 },
    { id: "d2", name: "Axle", elementType: "DRAWING", microversionId: MV2 },
    { id: "d3", name: "Axle v2", elementType: "DRAWING", microversionId: "3".repeat(24) },
  ];

  it("finds the Drawing tab by Catalog No., else by name (an exact name first); never by a default name", () => {
    expect(findDrawingTab(tabs, { catalogNumber: "2714-1001", name: "Plate" })?.id).toBe("d1");
    expect(findDrawingTab(tabs, { catalogNumber: "2714 - 1001".replace(/ /g, ""), name: "" })?.id).toBe("d1");
    expect(findDrawingTab(tabs, { catalogNumber: "", name: "axle" })?.id).toBe("d2");
    expect(findDrawingTab(tabs, { catalogNumber: "2714-9999", name: "Part 3" })).toBeNull();
    expect(findDrawingTab(tabs, { catalogNumber: "", name: "Part Studio 1" })).toBeNull(); // not a drawing
  });

  afterEach(() => resetDrawingExports());
  const part = (fields: Partial<AssemblyBomRow>) => testRow({ wvmType: "w", documentID: "doc", wvmID: "ws", ...fields });
  const deps = (exportPdf: () => Promise<Blob>, last: Record<string, string> = {}) => {
    const saveDrawing = vi.fn(async () => {});
    return {
      saveDrawing,
      deps: {
        api: { lastExports: async () => last, saveDrawing },
        sources: { listElements: vi.fn(async () => tabs), exportPdf },
        recordIdOf: (r: AssemblyBomRow) => r.id,
        failed: (name: string, error: string) => `${name}: ${error}`,
      },
    };
  };

  it("exports only changed drawings of made parts, reading each document's tabs once", async () => {
    const { deps: d, saveDrawing } = deps(async () => new Blob(["%PDF"]), { b: MV2 });
    const parts = [
      part({ id: "a", catalogNumber: "2714-1001", name: "Plate" }),
      part({ id: "b", catalogNumber: "", name: "Axle" }),
      part({ id: "c", catalogNumber: "2714-1001", name: "Bought", partType: "purchased" }),
    ];
    const out = await exportChangedDrawings(parts, d);
    expect(out).toEqual({ exported: 1, problems: [], unavailable: false });
    expect(saveDrawing).toHaveBeenCalledWith("a", expect.any(Blob), { elementId: "d1", microversion: MV1, tabName: "2714-1001 plate drawing" });
    expect(d.sources.listElements).toHaveBeenCalledTimes(1);
  });

  it("the server without a production files folder (FILES_NOT_CONFIGURED) switches drawings off for the session too", async () => {
    const noFolder = deps(async () => new Blob(["%PDF"]));
    noFolder.saveDrawing.mockRejectedValue(Object.assign(new Error("Files aren't set up"), { statusCode: 503, code: "FILES_NOT_CONFIGURED" }));
    const parts = [part({ id: "a", catalogNumber: "2714-1001", name: "Plate" }), part({ id: "b", catalogNumber: "", name: "Axle" })];
    expect(await exportChangedDrawings(parts, noFolder.deps)).toEqual({ exported: 0, problems: [], unavailable: true, off: "server" });
    expect(noFolder.saveDrawing).toHaveBeenCalledTimes(1); // stopped at the first: no line per drawing
    const next = deps(async () => new Blob(["%PDF"]));
    expect(await exportChangedDrawings(parts, next.deps)).toMatchObject({ exported: 0, problems: [], unavailable: true });
    expect(next.deps.sources.listElements).not.toHaveBeenCalled();
  });

  it("a failed export is a problem; the shell's refusal switches drawings off for the session", async () => {
    const failing = deps(async () => Promise.reject(new Error("boom")));
    expect((await exportChangedDrawings([part({ id: "a", catalogNumber: "2714-1001", name: "Plate" })], failing.deps)).problems).toEqual(["Plate: boom"]);

    const refused = deps(async () => Promise.reject({ code: "NOT_ALLOWED" }));
    const out = await exportChangedDrawings([part({ id: "a", catalogNumber: "2714-1001", name: "Plate" })], refused.deps);
    expect(out).toEqual({ exported: 0, problems: [], unavailable: true, off: "extension" });
    const again = deps(async () => new Blob(["%PDF"]));
    expect(await exportChangedDrawings([part({ id: "a", catalogNumber: "2714-1001", name: "Plate" })], again.deps)).toMatchObject({ exported: 0, unavailable: true });
    expect(again.deps.sources.listElements).not.toHaveBeenCalled();
  });
});
