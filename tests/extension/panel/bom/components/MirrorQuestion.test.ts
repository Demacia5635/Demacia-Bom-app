import { afterEach, describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import MirrorQuestion from "../../../../../extension/panel/bom/components/table/MirrorQuestion";
import MirrorAnswersList from "../../../../../extension/panel/bom/components/table/MirrorAnswersList";
import { findMirrorCandidates, mirrorQuestionKey, orderMirrorQuestions, type MirrorAnswer } from "../../../../../extension/panel/bom/rows/mirrorCopies";
import { setLanguage } from "../../../../../extension/panel/i18n/language";
import { namesClash } from "../../../../../extension/panel/bom/rows/mirrorLabels";
import type AssemblyBomRow from "../../../../../extension/panel/bom/models/assemblyBomRow";
import { testRow } from "../rows/testRows";

afterEach(() => setLanguage("en"));

const rows = () => [
  testRow({ id: "kit", entityID: "kit", name: "Gearbox", isAssembly: true, partType: "purchased", vendor: "REV" }),
  testRow({ id: "a", entityID: "a", name: "Input Slice", parentId: "kit", vendor: "REV", partType: "purchased" }),
  testRow({ id: "b", entityID: "b", name: "Output Slice", parentId: "kit", vendor: "REV", partType: "purchased" }),
  testRow({ id: "a-m", entityID: "a-m", name: "Input Slice-Mirrored" }),
  testRow({ id: "b-m", entityID: "b-m", name: "Output Slice-Mirrored" }),
  testRow({ id: "c", entityID: "c", name: "Hex collar", vendor: "WCP", partType: "purchased" }),
  testRow({ id: "c-m", entityID: "c-m", name: "Hex collar-Mirrored" }),
];

const render = (
  questions = findMirrorCandidates(rows(), []),
  saved = false,
  answers?: ReturnType<typeof createElement>,
  more: Partial<Parameters<typeof MirrorQuestion>[0]> = {}
) =>
  renderToStaticMarkup(
    createElement(MirrorQuestion, {
      questions,
      total: 2,
      saved,
      busy: false,
      canUndo: saved,
      onAnswer: () => {},
      onLater: () => {},
      onUndo: () => {},
      onSkip: () => {},
      answers,
      ...more,
    })
  )
    .replace(/&quot;/g, '"')
    .replace(/[⁨⁩]/g, "")
    // A side's name without onShow: plain text in a span.
    .replace(/<\/?span>/g, "");

describe("MirrorQuestion (above the BOM table)", () => {
  it("asks about the kit first, in English", () => {
    const shown = render();
    expect(shown).toContain("Mirrored copies of bought items (1 of 2)");
    expect(shown).toContain('Merge "Input Slice-Mirrored" and "Output Slice-Mirrored" into one more "Gearbox"?');
    expect(shown).toContain('Yes: they count as one more "Gearbox"');
    expect(shown).toMatch(/>Merge<.*>Keep separate<.*>Later</);
    // Undo and Skip first, shaped like the table's Undo / Redo (icons, with their tooltips).
    // No answer to take back yet: Undo is off.
    expect(shown).toMatch(/<button[^>]*disabled=""[^>]*title="Undo: take back the last answer and ask it again"/);
    expect(shown).toMatch(/title="Skip: go to the next question \(this one is asked again after the others\)"/);
    expect(shown.indexOf("lucide-undo2")).toBeLessThan(shown.indexOf("lucide-redo2"));
    expect(shown.indexOf("lucide-redo2")).toBeLessThan(shown.indexOf(">Merge<"));
  });

  it("then the part, in Hebrew, with the saved note", () => {
    setLanguage("he");
    const shown = render(findMirrorCandidates(rows(), []).slice(1), true);
    expect(shown).toContain("(2 מתוך 2)");
    expect(shown).toContain('לאחד את "Hex collar-Mirrored" עם "Hex collar"?');
    expect(shown).toContain("כן: שורה אחת, עם הכמויות יחד.");
    expect(shown).toContain("נשמר לכולם, במכלול הזה בלבד.");
    expect(shown).toMatch(/>איחוד<.*>להשאיר נפרד<.*>אחר כך</);
  });

  it("nothing to ask: nothing shown, or the saved note with Undo, and the list of answers", () => {
    expect(render([])).toBe("");
    const saved = render([], true);
    expect(saved).toContain("Saved for everyone, in this assembly only.");
    expect(saved).toContain("lucide-undo2");
    expect(render([], false, createElement("div", null, "the list"))).toContain("the list");
  });

  it("a mirrored sub-assembly: one item, offered as one more of the kit", () => {
    const kitRows = [
      testRow({ id: "max", entityID: "max", name: "MAXPlanetary (REV)", isAssembly: true, partType: "purchased", vendor: "REV" }),
      testRow({ id: "max-m", entityID: "max-m", name: "MAXPlanetary (REV)-Mirrored", isAssembly: true, partType: "purchased" }),
    ];
    const shown = render(findMirrorCandidates(kitRows, []));
    expect(shown).toContain('Merge "MAXPlanetary (REV)-Mirrored" into "MAXPlanetary (REV)" (one more "MAXPlanetary (REV)")?');
    expect(shown).toContain('Yes: it counts as one more "MAXPlanetary (REV)". No: it stays a separate bought assembly.');
  });
});

describe("finding the question's rows (the user's request, 2026-12-13)", () => {
  // A made "Part 1" in the drum, named like a bought "Part 1" in the top assembly.
  const sameNames = () => [
    testRow({ id: "drum", entityID: "drum", name: "Drum", isAssembly: true }),
    testRow({ id: "p-made", entityID: "p-made", name: "Part 1", catalogNumber: "2710-3015", parentId: "drum" }),
    testRow({ id: "p-bought", entityID: "p-bought", name: "Part 1", catalogNumber: "2710-3001", vendor: "REV", partType: "purchased" }),
  ];
  const all = sameNames();
  // A plain same name pairs only with the same shape (mirrorCopies.ts).
  const sameShape = new Map([
    ["p-made", "shape-1"],
    ["p-bought", "shape-1"],
  ]);
  const placeOf = (row: AssemblyBomRow) => ({
    row: ({ "p-made": 26, "p-bought": 3 } as Record<string, number>)[row.id],
    parent: row.parentId ? String(all.find((r) => r.id === row.parentId)?.name) : "Top",
  });

  it("each side: its catalog number, then its name; where it is when the names are the same", () => {
    const shown = render(findMirrorCandidates(sameNames(), [], sameShape), false, undefined, { placeOf });
    expect(shown).toContain('Merge 2710-3015 (Part 1) [row 26, in "Drum"] into 2710-3001 (Part 1) [row 3, in "Top"]?');
  });

  it("not shown in the table (no row number): only its assembly", () => {
    const shown = render(findMirrorCandidates(sameNames(), [], sameShape), false, undefined, { placeOf: (r) => ({ ...placeOf(r), row: undefined }) });
    expect(shown).toContain('Merge 2710-3015 (Part 1) [in "Drum"] into 2710-3001 (Part 1) [in "Top"]?');
  });

  it("in Hebrew", () => {
    setLanguage("he");
    const shown = render(findMirrorCandidates(sameNames(), [], sameShape), false, undefined, { placeOf });
    expect(shown).toContain('לאחד את 2710-3015 (Part 1) [שורה 26, בתוך "Drum"] עם 2710-3001 (Part 1) [שורה 3, בתוך "Top"]?');
  });

  it("different names: the catalog numbers, without where", () => {
    const numbered = rows().map((r) => (r.id === "c" ? { ...r, catalogNumber: "WCP-0123" } : r));
    const shown = render(findMirrorCandidates(numbered, []).slice(1), false, undefined, { placeOf });
    expect(shown).toContain('Merge "Hex collar-Mirrored" into WCP-0123 (Hex collar)?');
  });

  it("a click on a side shows its rows", () => {
    const shown = render(findMirrorCandidates(sameNames(), [], sameShape), false, undefined, { placeOf, onShow: () => {} });
    expect(shown).toMatch(/<button type="button" class="mirror-item-link mirror-item-copy" title="Show it in the BOM">2710-3015 \(Part 1\) \[row 26, in "Drum"\]<\/button>/);
    expect(shown).toMatch(/<button type="button" class="mirror-item-link mirror-item-original" title="Show it in the BOM">2710-3001 \(Part 1\)/);
  });

  it("same or close names: letters and digits, case ignored", () => {
    expect(namesClash("Part 1", "part-1")).toBe(true);
    expect(namesClash("Part 1", "Part 1")).toBe(true);
    expect(namesClash("Hex collar-Mirrored", "Hex collar")).toBe(false);
    expect(namesClash("", "")).toBe(false);
  });
});

describe("MirrorAnswersList (opens like the Publish dialog's changes)", () => {
  const answers: MirrorAnswer[] = [
    { kind: "part", mirrored: "m", original: "o", same: true, at: "2026-12-13T19:40:00Z" },
    { kind: "kit", mirrored: "k-m", original: "k", same: false, at: "2026-12-13T19:41:00Z" },
    { kind: "part", mirrored: "gone", original: "o", same: false, at: "2026-12-13T19:39:00Z" },
  ];
  const names = new Map([
    [
      mirrorQuestionKey({ kind: "part", mirroredKey: "m", originalKey: "o" }),
      { mirrored: [{ name: "Hex collar-Mirrored", number: "2710-3015" }], original: { name: "Hex collar", number: "" } },
    ],
    [
      mirrorQuestionKey({ kind: "kit", mirroredKey: "k-m", originalKey: "k" }),
      { mirrored: [{ name: "MAXPlanetary (REV)-Mirrored", number: "" }], original: { name: "MAXPlanetary (REV)", number: "" } },
    ],
  ]);
  const list = () =>
    renderToStaticMarkup(createElement(MirrorAnswersList, { answers, names, busy: false, onTakeBack: () => {} }))
      .replace(/&quot;/g, '"')
      .replace(/[⁨⁩]/g, "");

  it("lists every answer, newest first, with Take back", () => {
    const shown = list();
    expect(shown).toMatch(/<details class="publish-progress publish-changes[^"]*" aria-label="Answers in this assembly"/);
    expect(shown).toContain("<summary");
    expect(shown).toContain("3 answers saved for mirrored copies in this assembly.");
    const kitAt = shown.indexOf('"MAXPlanetary (REV)-Mirrored" → "MAXPlanetary (REV)": Kept separate');
    const partAt = shown.indexOf('2710-3015 (Hex collar-Mirrored) → "Hex collar": Merged');
    const goneAt = shown.indexOf("an item no longer in this assembly: Kept separate");
    expect(kitAt).toBeGreaterThan(-1);
    expect(partAt).toBeGreaterThan(kitAt);
    expect(goneAt).toBeGreaterThan(partAt);
    expect(shown.match(/>Take back</g)).toHaveLength(3);
  });

  it("in Hebrew", () => {
    setLanguage("he");
    const shown = list();
    expect(shown).toContain("התשובות במכלול הזה");
    expect(shown).toContain("3 תשובות על עותקים משוקפים נשמרו במכלול הזה.");
    expect(shown).toContain('2710-3015 (Hex collar-Mirrored) ← "Hex collar": מוזג');
    expect(shown).toContain(">ביטול התשובה<");
  });
});

describe("orderMirrorQuestions (Skip / Undo)", () => {
  it("a skipped question goes behind the others; an undone one comes first", () => {
    const open = findMirrorCandidates(rows(), []);
    const [kit, part] = open.map(mirrorQuestionKey);
    expect(orderMirrorQuestions(open, [kit], null).map(mirrorQuestionKey)).toEqual([part, kit]);
    expect(orderMirrorQuestions(open, [], part).map(mirrorQuestionKey)).toEqual([part, kit]);
    expect(orderMirrorQuestions(open, [part], part).map(mirrorQuestionKey)).toEqual([part, kit]);
  });
});
