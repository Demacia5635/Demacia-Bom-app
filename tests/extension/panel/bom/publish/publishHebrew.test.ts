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
    expect(x.next).toContain("לחצו שוב על פרסום בום");
    expect(rowRules.FIELD_LABELS.material).toBe("חומר");
    expect(rowRules.FIELD_LABELS.wantStl).toBe("STL");
    expect(rowRules.describeFieldValue("wantStl", true)).toBe("כן");
    expect(rowRules.describeFieldValue("name", "")).toBe("(ריק)");
    // The stored engineer "Standard Part" is shown, never stored, as "Standard item".
    expect(rowRules.FIELD_LABELS.engineer).toBe("מתכנן");
    expect(rowRules.describeFieldValue("engineer", rowRules.STANDARD_PART_ENGINEER)).toBe("פריט סטנדרטי");
    expect(rowRules.engineerText("Dana")).toBe("Dana");
    expect(describeAge(0, 5 * 60000)).toBe("לפני ⁨5⁩ דק׳");
    expect(quotedList(["A", "B"])).toBe('"⁨A⁩" ו-"⁨B⁩"');
    setLanguage("en");
    expect(rowRules.FIELD_LABELS.material).toBe("Material");
    expect(quotedList(["A", "B"])).toBe('"A" and "B"');
    expect(rowRules.engineerText(rowRules.STANDARD_PART_ENGINEER)).toBe("Standard item");
    expect(rowRules.STANDARD_PART_ENGINEER).toBe("Standard Part");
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

describe("catalog-number problems in Hebrew (Web's catalogProblemText)", () => {
  afterEach(() => setLanguage("en"));

  it("follow the switch; the English is the shared check's own message", async () => {
    const { findWorkOrderProblems, TOP_ASSEMBLY_ID } = await import("../../../../../extension/panel/bom/problems/workOrderProblems");
    const part = testRow({ id: "p", name: "Plate", catalogNumber: "12-34", material: "Aluminum", engineer: "Dana" });
    const top = { name: "Gripper", number: "" };
    const textOf = () => {
      const problems = findWorkOrderProblems([part], top, "");
      return [problems.get("p")?.get("catalogNumber"), problems.get(TOP_ASSEMBLY_ID)?.get("catalogNumber")];
    };
    const english = textOf();
    expect(english.every((s) => typeof s === "string" && s.length > 0 && !/[֐-׿]/.test(s))).toBe(true);
    setLanguage("he");
    const hebrew = textOf();
    hebrew.forEach((s, i) => {
      expect(s).toMatch(/[֐-׿]/);
      expect(s).not.toBe(english[i]);
    });
  });
});
