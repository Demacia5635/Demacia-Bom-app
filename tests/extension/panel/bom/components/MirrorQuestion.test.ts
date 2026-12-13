import { afterEach, describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import MirrorQuestion from "../../../../../extension/panel/bom/components/table/MirrorQuestion";
import { findMirrorCandidates } from "../../../../../extension/panel/bom/rows/mirrorCopies";
import { setLanguage } from "../../../../../extension/panel/i18n/language";
import { testRow } from "../rows/testRows";

afterEach(() => setLanguage("en"));

const rows = () => [
  testRow({ id: "kit", entityID: "kit", name: "Gearbox", isAssembly: true, markedStandard: true, vendor: "REV" }),
  testRow({ id: "a", entityID: "a", name: "Input Slice", parentId: "kit", vendor: "REV" }),
  testRow({ id: "b", entityID: "b", name: "Output Slice", parentId: "kit", vendor: "REV" }),
  testRow({ id: "a-m", entityID: "a-m", name: "Input Slice-Mirrored" }),
  testRow({ id: "b-m", entityID: "b-m", name: "Output Slice-Mirrored" }),
  testRow({ id: "c", entityID: "c", name: "Hex collar", vendor: "WCP" }),
  testRow({ id: "c-m", entityID: "c-m", name: "Hex collar-Mirrored" }),
];

const render = (questions = findMirrorCandidates(rows(), []), saved = false) =>
  renderToStaticMarkup(createElement(MirrorQuestion, { questions, total: 2, saved, busy: false, onAnswer: () => {}, onLater: () => {} }))
    .replace(/&quot;/g, '"')
    .replace(/[⁨⁩]/g, "");

describe("MirrorQuestion (above the BOM table)", () => {
  it("asks about the kit first, in English", () => {
    const shown = render();
    expect(shown).toContain("Mirrored copies of bought parts (1 of 2)");
    expect(shown).toContain('Are "Input Slice-Mirrored" and "Output Slice-Mirrored" the same assembly as "Gearbox"?');
    expect(shown).toContain('Yes: they count as one more "Gearbox"');
    expect(shown).toMatch(/>Yes<.*>No<.*>Later</);
  });

  it("then the part, in Hebrew, with the saved note", () => {
    setLanguage("he");
    const shown = render(findMirrorCandidates(rows(), []).slice(1), true);
    expect(shown).toContain("(2 מתוך 2)");
    expect(shown).toContain('האם "Hex collar-Mirrored" הוא אותו חלק כמו "Hex collar"?');
    expect(shown).toContain("נשמר לכולם, בהרכבה הזו בלבד.");
    expect(shown).toMatch(/>כן<.*>לא<.*>אחר כך</);
  });

  it("nothing to ask: nothing shown, or just the saved note", () => {
    expect(render([])).toBe("");
    expect(render([], true)).toContain("Saved for everyone, in this assembly only.");
  });

  it("a mirrored sub-assembly: one item, asked about as the same assembly", () => {
    const kitRows = [
      testRow({ id: "max", entityID: "max", name: "MAXPlanetary (REV)", isAssembly: true, markedStandard: true, vendor: "REV" }),
      testRow({ id: "max-m", entityID: "max-m", name: "MAXPlanetary (REV)-Mirrored", isAssembly: true, markedStandard: true }),
    ];
    const shown = render(findMirrorCandidates(kitRows, []));
    expect(shown).toContain('Is "MAXPlanetary (REV)-Mirrored" the same assembly as "MAXPlanetary (REV)"?');
    expect(shown).toContain('Yes: it counts as one more "MAXPlanetary (REV)". No: it stays a separate bought assembly.');
  });
});
