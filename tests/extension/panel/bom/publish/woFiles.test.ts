import { afterEach, describe, expect, it, vi } from "vitest";

// Telemetry (reached through the imports) listens for the page closing: give it a stand-in.
(globalThis as { addEventListener?: unknown }).addEventListener ??= () => {};
const { applyToAll, choicesToSend, partsLeft } = await import("../../../../../extension/panel/bom/publish/woFiles");
const { exportChangedDrawings, findDrawingTab, resetDrawingExports } = await import("../../../../../extension/panel/bom/publish/drawings");
const { testRow } = await import("../rows/testRows");
import type AssemblyBomRow from "../../../../../extension/panel/bom/models/assemblyBomRow";

const pending = [
  { partId: "a", name: "Plate", catalogNumber: "2714-1001", files: ["plate.nc"] },
  { partId: "b", name: "Axle", catalogNumber: "2714-1002", files: ["axle.nc", "axle.png"] },
];

describe("work-order file states (#40: no automatic states)", () => {
  it("every part needs an answer; Apply to all answers them all; only these parts' answers are sent", () => {
    expect(partsLeft(pending, {}).map((p) => p.partId)).toEqual(["a", "b"]);
    expect(partsLeft(pending, { a: "old" }).map((p) => p.partId)).toEqual(["b"]);
    expect(partsLeft(pending, { a: "old", b: "bogus" as never }).map((p) => p.partId)).toEqual(["b"]);
    const all = applyToAll(pending, "obsolete");
    expect(all).toEqual({ a: "obsolete", b: "obsolete" });
    expect(partsLeft(pending, all)).toEqual([]);
    expect(choicesToSend(pending, { ...all, b: "upToDate", other: "old" })).toEqual({ a: "obsolete", b: "upToDate" });
  });
});

describe("drawings (#40)", () => {
  const tabs = [
    { id: "e1", name: "Part Studio 1", elementType: "PARTSTUDIO" },
    { id: "d1", name: "2714-1001 plate drawing", elementType: "DRAWING", microversionId: "mv1" },
    { id: "d2", name: "Axle", elementType: "DRAWING", microversionId: "mv2" },
    { id: "d3", name: "Axle v2", elementType: "DRAWING", microversionId: "mv3" },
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
        sources: { listElements: vi.fn(async () => tabs), exportPdf, tabLink: (_d: string, _w: string, e: string) => `link/${e}` },
        recordIdOf: (r: AssemblyBomRow) => r.id,
        failed: (name: string, error: string) => `${name}: ${error}`,
      },
    };
  };

  it("exports only changed drawings of made parts, reading each document's tabs once", async () => {
    const { deps: d, saveDrawing } = deps(async () => new Blob(["%PDF"]), { b: "mv2" });
    const parts = [
      part({ id: "a", catalogNumber: "2714-1001", name: "Plate" }),
      part({ id: "b", catalogNumber: "", name: "Axle" }),
      part({ id: "c", catalogNumber: "2714-1001", name: "Bought", partType: "purchased" }),
    ];
    const out = await exportChangedDrawings(parts, d);
    expect(out).toEqual({ exported: 1, problems: [], unavailable: false });
    expect(saveDrawing).toHaveBeenCalledWith("a", expect.any(Blob), { elementId: "d1", microversion: "mv1", link: "link/d1", tabName: "2714-1001 plate drawing" });
    expect(d.sources.listElements).toHaveBeenCalledTimes(1);
  });

  it("a failed export is a problem; the shell's refusal switches drawings off for the session", async () => {
    const failing = deps(async () => Promise.reject(new Error("boom")));
    expect((await exportChangedDrawings([part({ id: "a", catalogNumber: "2714-1001", name: "Plate" })], failing.deps)).problems).toEqual(["Plate: boom"]);

    const refused = deps(async () => Promise.reject({ code: "NOT_ALLOWED" }));
    const out = await exportChangedDrawings([part({ id: "a", catalogNumber: "2714-1001", name: "Plate" })], refused.deps);
    expect(out).toEqual({ exported: 0, problems: [], unavailable: true });
    const again = deps(async () => new Blob(["%PDF"]));
    expect(await exportChangedDrawings([part({ id: "a", catalogNumber: "2714-1001", name: "Plate" })], again.deps)).toMatchObject({ exported: 0, unavailable: true });
    expect(again.deps.sources.listElements).not.toHaveBeenCalled();
  });
});
