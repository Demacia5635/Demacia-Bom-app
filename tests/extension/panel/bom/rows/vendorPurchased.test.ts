import { afterEach, describe, expect, it, vi } from "vitest";

// "If a part has a vendor, it should automatically be marked as Purchased" (the user's rule, 2026-12-22).
(globalThis as { addEventListener?: unknown }).addEventListener ??= () => {};
vi.mock("../../../../../shared/util/api/ApiService", () => ({ fetchFromApi: vi.fn(), authHeader: () => ({}), setAuthHooks: () => {}, ApiRequestError: class extends Error {} }));
const { setLanguage } = await import("../../../../../extension/panel/i18n/language");
const { markVendorPurchased } = await import("../../../../../extension/panel/bom/rows/vendorPurchased");
const { markMirroredBought } = await import("../../../../../extension/panel/bom/rows/mirrorCopies");
const { applyTableEdit } = await import("../../../../../extension/panel/bom/rows/tableEdit");
const { withChangeTracking, markBoughtInsides } = await import("../../../../../extension/panel/bom/rows/rowRules");
const { default: buildAssemblyBomColumns } = await import("../../../../../extension/panel/bom/components/table/assemblyBomColumns");
const { readTreeCache, treeCacheKey } = await import("../../../../../extension/panel/bom/load/treeCache");
const { testRow } = await import("./testRows");

afterEach(() => setLanguage("en"));

const loaded = (fields: Parameters<typeof testRow>[0]) => withChangeTracking(testRow(fields), null);
const byId = (rows: ReturnType<typeof testRow>[], id: string) => rows.find((r) => r.id === id)!;

describe("a vendor makes an item Purchased on load", () => {
  it("a Regular part with a vendor: Purchased, an unpublished change, said on hover", () => {
    const out = markVendorPurchased([loaded({ id: "v", vendor: "McMaster" }), loaded({ id: "n" })]);
    expect(byId(out, "v")).toMatchObject({ partType: "purchased", partTypeFromVendor: true, modified: ["partType"] });
    expect(byId(out, "n").partType ?? "regular").toBe("regular");
    expect(byId(out, "n")).not.toHaveProperty("partTypeFromVendor");
  });

  it("saved Regular too (the user's choice: always Purchased)", () => {
    const out = markVendorPurchased([loaded({ id: "v", vendor: "REV", partType: "regular", partTypeSaved: "regular" })]);
    expect(byId(out, "v")).toMatchObject({ partType: "purchased", partTypeFromVendor: true });
  });

  it("Standard Content stays Standard; Standard and Purchased picks are kept; a blank vendor is none", () => {
    const rows = [
      loaded({ id: "sc", vendor: "McMaster", isStandardContent: true }),
      loaded({ id: "st", vendor: "McMaster", partType: "standard" }),
      loaded({ id: "pu", vendor: "McMaster", partType: "purchased", partTypeSaved: "purchased" }),
      loaded({ id: "bl", vendor: "   " }),
    ];
    expect(markVendorPurchased(rows)).toBe(rows);
  });

  it("a Part type already changed (a saved copy of the tree) is kept", () => {
    const row = { ...loaded({ id: "v", vendor: "REV" }), modified: ["partType"] };
    const rows = [row];
    expect(markVendorPurchased(rows)).toBe(rows);
  });

  it("a vendor kit is one bought item: its insides aren't marked", () => {
    const rows = [
      loaded({ id: "kit", isAssembly: true, vendor: "WCP" }),
      loaded({ id: "in", parentId: "kit", vendor: "WCP" }),
    ];
    const out = markVendorPurchased(rows);
    expect(byId(out, "kit")).toMatchObject({ partType: "purchased", partTypeFromVendor: true });
    expect(byId(out, "in")).not.toHaveProperty("partTypeFromVendor");
    expect(byId(markBoughtInsides(out), "in").insideBought).toBe(true);
  });

  it("then a mirrored copy of the vendor part is Standard (the order the load uses)", () => {
    const out = markMirroredBought(markVendorPurchased([loaded({ id: "v", name: "Bearing", vendor: "VEX" }), loaded({ id: "m", name: "Bearing-Mirrored" })]));
    expect(byId(out, "v").partType).toBe("purchased");
    expect(byId(out, "m")).toMatchObject({ partType: "standard", partTypeFromMirror: true });
  });
});

describe("it can still be changed in the list", () => {
  it("picking Regular keeps it Regular (until the next load) and drops the note", () => {
    const rows = markVendorPurchased([loaded({ id: "v", vendor: "McMaster" })]);
    const { nextRows } = applyTableEdit(rows, [{ ...rows[0], partType: "regular" }], false);
    expect(byId(nextRows, "v").partType).toBe("regular");
    expect(byId(nextRows, "v").partTypeFromVendor).toBeUndefined();
    expect(byId(nextRows, "v").modified ?? []).not.toContain("partType");
  });
});

describe("the hover note", () => {
  const cellTitle = (row: ReturnType<typeof testRow>) =>
    buildAssemblyBomColumns().find((c) => c.key === "partType")!.cellTitle!(row);

  it("says why, in English and Hebrew, while it's unpublished", () => {
    const [row] = markVendorPurchased([loaded({ id: "v", vendor: "McMaster" })]);
    expect(cellTitle(row)).toBe("Marked purchased: it has a vendor");
    setLanguage("he");
    expect(cellTitle(row)).toBe("סומן כקנוי: יש לו ספק");
  });
});

describe("a saved copy of the tree from before the rule (version 13)", () => {
  it("gets the mark, and keeps a Part type changed in it", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    });
    const key = treeCacheKey({ documentID: "d", wvmType: "w", wvmID: "w", elementID: "e" });
    const rows = [loaded({ id: "v", vendor: "REV" }), { ...loaded({ id: "k", vendor: "REV" }), modified: ["partType"] }];
    store.set(key, JSON.stringify({ v: 13, savedAt: 1, rows, rootBomDB: null, rootBom: null }));
    const read = readTreeCache(key)!;
    expect(read.v).toBe(14);
    expect(byId(read.rows, "v")).toMatchObject({ partType: "purchased", partTypeFromVendor: true });
    expect(byId(read.rows, "k")).not.toHaveProperty("partTypeFromVendor");
    vi.unstubAllGlobals();
  });
});
