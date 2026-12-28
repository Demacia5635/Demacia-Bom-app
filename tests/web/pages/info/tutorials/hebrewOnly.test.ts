import { describe, expect, it } from "vitest";
import { INTRO, SECTIONS } from "../../../../../web/pages/info/tutorials/tutorialsContent";

/**
 * The Hebrew tutorial is all Hebrew (the user's request, 2026-12-07): the only
 * English is what the Hebrew site itself keeps in English. A Latin word
 * outside this list is a text (or an on-screen label in [[...]]) still to
 * translate.
 */
const ALLOWED = [
  // Product and format names.
  "Demacia PIM", "Demacia", "Onshape", "Part Studio", "STL", "Parasolid", "CNC", "CSV", "PDF", "ZIP", "CAD", "Excel",
  "Google Drive", "Google", "Drive", "G-code", "Chrome",
  // Key names.
  "Ctrl", "Shift", "Alt", "Enter", "Esc", "Tab", "F2", "PageUp", "PageDown", "Home", "End",
  // Catalog-number patterns, and the sort labels' letters (מיון A → Z).
  "AABB-CDEF", "AAAA-BBBB", "A", "Z", "C", "D", "F", "R", "V", "X", "Y",
];

/** Every Hebrew text of the tutorial: headings, paragraphs, lists and picture captions. */
function hebrewTexts(): { where: string; text: string }[] {
  const out = [{ where: "intro", text: INTRO.he.title }, { where: "intro", text: INTRO.he.text }];
  for (const s of SECTIONS) {
    out.push({ where: s.id, text: s.title.he }, { where: s.id, text: s.purpose.he });
    for (const t of s.topics) {
      const where = `${s.id}/${t.id}`;
      out.push({ where, text: t.title.he }, ...t.points.he.map((text) => ({ where, text })));
      for (const m of t.media ?? []) out.push({ where: `${where} (${m.file})`, text: m.alt.he });
    }
  }
  return out;
}

/** The Latin words left in a text once the allowed names are taken out. */
export function latinWords(text: string): string[] {
  let rest = text;
  // Longest first, as whole words ("Google Drive" before "Google").
  for (const word of [...ALLOWED].sort((a, b) => b.length - a.length)) {
    rest = rest.replace(new RegExp(`(?<![A-Za-z])${word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![A-Za-z])`, "g"), " ");
  }
  return rest.match(/[A-Za-z][A-Za-z'’-]*/g) ?? [];
}

describe("Hebrew tutorial", () => {
  it("has no English beyond what the Hebrew site keeps in English", () => {
    const found = hebrewTexts().flatMap(({ where, text }) => latinWords(text).map((w) => `${where}: ${w}`));
    expect(found).toEqual([]);
  });

  it("the check itself: names and keys pass, other English is caught", () => {
    expect(latinWords("פתחו את Part Studio ב-Onshape ולחצו Ctrl+Z")).toEqual([]);
    expect(latinWords("לחצו [[Save part]]")).toEqual(["Save", "part"]);
  });
});
