import { describe, expect, it } from "vitest";

(globalThis as { addEventListener?: unknown }).addEventListener ??= () => {};
const { tabKindOf, TAB_KIND_MESSAGES } = await import("../../../../extension/panel/app/tabType");

describe("the panel's tab-type check", () => {
  it("shows the BOM only for assemblies", () => {
    expect(tabKindOf("ASSEMBLY")).toBe("assembly");
    expect(tabKindOf("PARTSTUDIO")).toBe("partstudio");
    expect(tabKindOf("DRAWING")).toBe("other");
    expect(tabKindOf(undefined)).toBe("other");
  });

  it("says plainly what to do on other tabs (approved wording)", () => {
    expect(TAB_KIND_MESSAGES.partstudio).toBe(
      "This is a Part Studio. Demacia BOM works with assemblies: open an assembly tab to see its bill of materials."
    );
    expect(TAB_KIND_MESSAGES.other).toBe("This tab isn't an assembly. Open an assembly tab to see its bill of materials.");
  });
});
