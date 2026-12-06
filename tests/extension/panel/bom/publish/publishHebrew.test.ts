import { afterEach, describe, expect, it } from "vitest";

// Telemetry (reached through the imports) listens for the page closing: give it a stand-in.
(globalThis as { addEventListener?: unknown }).addEventListener ??= () => {};
const { setLanguage } = await import("../../../../../extension/panel/i18n/language");
const { explainPublishError, describePublishError } = await import("../../../../../extension/panel/bom/publish/publishErrors");
const rowRules = await import("../../../../../extension/panel/bom/rows/rowRules");
const { quotedList } = await import("../../../../../extension/panel/bom/rows/sameParts");
const { describeAge } = await import("../../../../../extension/panel/bom/load/treeCache");
const { suggestFix } = await import("../../../../../extension/panel/bom/problems/problemFixes");
const { testRow } = await import("../rows/testRows");

describe("publishing and checks in Hebrew", () => {
  afterEach(() => setLanguage("en"));

  it("errors, labels, values and ages follow the switch", () => {
    setLanguage("he");
    const x = explainPublishError({ source: "onshape", onshapeStatus: 429, message: "slow down" });
    expect(x.cause).toBe("Onshape מגביל את מספר הבקשות שאנחנו שולחים.");
    expect(x.next).toContain("לחצו שוב על פרסום BOM");
    expect(rowRules.FIELD_LABELS.material).toBe("חומר");
    expect(rowRules.FIELD_LABELS.wantStl).toBe("STL");
    expect(rowRules.describeFieldValue("wantStl", true)).toBe("כן");
    expect(rowRules.describeFieldValue("name", "")).toBe("(ריק)");
    expect(describeAge(0, 5 * 60000)).toBe("לפני ⁨5⁩ דק׳");
    expect(quotedList(["A", "B"])).toBe('"⁨A⁩" ו-"⁨B⁩"');
    setLanguage("en");
    expect(rowRules.FIELD_LABELS.material).toBe("Material");
    expect(quotedList(["A", "B"])).toBe('"A" and "B"');
  });

  it("the notes read as values switch too", () => {
    setLanguage("he");
    expect(rowRules.MATERIAL_IN_ONSHAPE_NOTE).toMatch(/^שנו את החומר/);
    expect(rowRules.FILLED_FROM_NAME_NOTE).toBe("מולא מהשם; יישמר בפרסום.");
    setLanguage("en");
    expect(rowRules.FILLED_FROM_NAME_NOTE).toBe("Filled from the name; saved when you publish.");
  });

  it("a suggested fix counts one and many", () => {
    setLanguage("he");
    const rows = [testRow({ id: "a", material: "Aluminum" }), testRow({ id: "b", material: "" })];
    expect(suggestFix(rows[1], "material", rows, "")?.label).toBe("שימוש ב-⁨Aluminum⁩ (בשימוש ב-⁨1⁩ חלק כאן)");
  });

  it("an unexpected error keeps its English technical line", () => {
    setLanguage("he");
    const text = describePublishError(new TypeError("x is undefined"), "Publish BOM");
    expect(text).toMatch(/x is undefined|TypeError/);
  });
});
