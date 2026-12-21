import { describe, expect, it } from "vitest";

// Telemetry (reached through the imports) listens for the page closing: give it a stand-in.
(globalThis as { addEventListener?: unknown }).addEventListener ??= () => {};
const { migrateFrom12, readTreeCache } = await import("../../../../../extension/panel/bom/load/treeCache");
const { testRow } = await import("../rows/testRows");
import type AssemblyBomRow from "../../../../../extension/panel/bom/models/assemblyBomRow";

/** A row as cache version 12 saved it: the Standard tick, description among the edited cells. */
function old(fields: Record<string, unknown>, loaded: Record<string, unknown>): AssemblyBomRow {
  const base = { name: "Plate", description: "", catalogNumber: "2714-1001", engineer: "", material: "", price: 0, comments: "", wantStl: false, wantParasolid: false, markedStandard: false };
  return testRow({ source: "db", ...base, ...fields, loaded: { ...base, ...loaded }, baseline: { ...base, ...loaded } } as never);
}

describe("a tree saved before Part type (#44, version 12) keeps its unpublished edits", () => {
  it("a tick the user set becomes Purchased; one they removed, Regular; other edits stay; description edits go", () => {
    const ticked = migrateFrom12(old({ markedStandard: true, comments: "check", modified: ["markedStandard", "comments"] }, {}));
    expect(ticked).toMatchObject({ partType: "purchased", comments: "check" });
    expect(ticked.modified).toEqual(["comments", "partType"]);
    expect(ticked).not.toHaveProperty("markedStandard");

    const unticked = migrateFrom12(old({ markedStandard: false, modified: ["markedStandard"] }, { markedStandard: true }));
    expect([unticked.partType, unticked.modified]).toEqual(["regular", []]);

    const described = migrateFrom12(old({ description: "new words", modified: ["description"] }, {}));
    expect(described.modified).toEqual([]);
  });

  it("a mark set on load (a vendor, a mirrored copy) isn't the user's: worked out again; Standard Content stays Standard", () => {
    const vendor = migrateFrom12(old({ markedStandard: true, vendor: "McMaster" }, { markedStandard: true }));
    expect([vendor.partType, vendor.modified]).toEqual(["regular", []]);
    const mirror = migrateFrom12(old({ markedStandard: true, markedStandardFromMirror: true, modified: ["markedStandard"] }, {}));
    expect([mirror.partType, mirror.modified]).toEqual(["regular", []]);
    expect(mirror).not.toHaveProperty("markedStandardFromMirror");
    const screw = migrateFrom12(old({ isStandardContent: true }, {}));
    expect(screw.partType).toBe("standard");
  });

  it("is read as the current version", () => {
    const key = "demacia-bom-tree:test";
    const store = new Map<string, string>();
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
    store.set(key, JSON.stringify({ v: 12, savedAt: 1, rows: [old({ markedStandard: true, modified: ["markedStandard"] }, {})], rootBomDB: null, rootBom: null }));
    expect(readTreeCache(key)?.rows[0]).toMatchObject({ partType: "purchased", modified: ["partType"] });
    store.set(key, JSON.stringify({ v: 11, savedAt: 1, rows: [], rootBomDB: null, rootBom: null }));
    expect(readTreeCache(key)).toBeNull();
  });
});
