import { describe, expect, it, vi } from "vitest";

// A purchased item's Designer is its producer (the user, 2026-12-24): display only.
(globalThis as { addEventListener?: unknown }).addEventListener ??= () => {};
vi.mock("../../../../../shared/util/api/ApiService", () => ({ fetchFromApi: vi.fn(), authHeader: () => ({}), setAuthHooks: () => {}, ApiRequestError: class extends Error {} }));
const { setLanguage } = await import("../../../../../extension/panel/i18n/language");
const { rowDesignerText } = await import("../../../../../extension/panel/bom/rows/designer");
const { default: buildAssemblyBomColumns } = await import("../../../../../extension/panel/bom/components/table/assemblyBomColumns");
const { testRow } = await import("./testRows");

setLanguage("en");

describe("the Designer a row shows", () => {
  it("names a purchased item's producer: its vendor, else its catalog number's maker, else a generic item", () => {
    expect(rowDesignerText(testRow({ partType: "purchased", vendor: "Acme", engineer: "Standard Part" }))).toBe("Acme");
    const am = rowDesignerText(testRow({ partType: "purchased", vendor: "", catalogNumber: "am-2235a", engineer: "Standard Part" }));
    expect(am).not.toBe("Standard Part");
    expect(am).not.toBe("");
    expect(rowDesignerText(testRow({ partType: "purchased", vendor: "", catalogNumber: "", engineer: "Standard Part" }))).toBe("Generic Purchased Item");
  });
  it("says Standard Item for Standard Content and standard parts, whatever their type field says", () => {
    expect(rowDesignerText(testRow({ isStandardContent: true, partType: "purchased", engineer: "Standard Part" }))).toBe("Standard Item");
    expect(rowDesignerText(testRow({ partType: "standard", engineer: "Standard Part" }))).toBe("Standard Item");
  });
  it("keeps a regular part's designer", () => {
    expect(rowDesignerText(testRow({ partType: "regular", engineer: "Dana" }))).toBe("Dana");
  });
  it("is what the BOM table's Designer cell shows, while the value stays the saved engineer", () => {
    const col = buildAssemblyBomColumns({} as never).find((c) => c.key === "engineer")!;
    const row = testRow({ partType: "purchased", vendor: "Acme", engineer: "Standard Part" });
    expect(col.shown!(row)).toBe("Acme");
    expect(col.shown!(testRow({ partType: "regular", engineer: "" }))).toBe(""); // empty: the default engineer shows greyed
    expect(row.engineer).toBe("Standard Part");
  });
});
