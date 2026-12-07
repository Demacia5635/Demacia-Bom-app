import { afterEach, describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import SameNumberNotice from "../../../../../extension/panel/bom/components/table/SameNumberNotice";
import { findSameNumberGroups } from "../../../../../extension/panel/bom/rows/sameParts";
import { setLanguage } from "../../../../../extension/panel/i18n/language";
import { testRow } from "../rows/testRows";

afterEach(() => setLanguage("en"));

const rows = () => [
  testRow({ id: "a", name: "Plate", catalogNumber: "2710-4201" }),
  testRow({ id: "b", name: "Bracket", catalogNumber: "2710-4201" }),
  testRow({ id: "c", name: "Spacer", catalogNumber: "2710-4202" }),
  testRow({ id: "d", name: "Arm", catalogNumber: "2710-4202", isAssembly: true }),
  testRow({ id: "e", name: "Bolt", catalogNumber: "2710-4203" }),
  testRow({ id: "f", name: "Bolt", catalogNumber: "2710-4203" }),
];
const html = () => renderToStaticMarkup(createElement(SameNumberNotice, { groups: findSameNumberGroups(rows()), onCombine: () => {} }));

describe("SameNumberNotice (above the BOM table) renders every kind of group", () => {
  it("in English: copies, different names, and one with an assembly", () => {
    const shown = html().replace(/&quot;/g, '"');
    expect(shown).toContain('used by the part "Plate" and the part "Bracket", which have different names');
    expect(shown).toContain('used by the part "Spacer" and the assembly "Arm". Give each');
    expect(shown).toMatch(/2 parts named "Bolt"/);
  });

  it("in Hebrew", () => {
    setLanguage("he");
    const shown = html().replace(/&quot;/g, '"').replace(/[⁨⁩]/g, "");
    expect(shown).toContain('משמש את החלק "Plate" ואת החלק "Bracket", עם שמות שונים');
    expect(shown).toContain('משמש את החלק "Spacer" ואת ההרכבה "Arm".');
  });
});
