import { describe, expect, it } from "vitest";
import { inLanguage } from "../../../../shared/i18n/language";
import { errorSamples } from "../../../../web/pages/dev/errors/errorSamples";

/**
 * Every problem message (the #/dev/errors list): each has its own words in
 * both languages, says no ids or codes, and only a real bug says "Something
 * went wrong".
 */
const samples = errorSamples();
const HEBREW = /\p{Script=Hebrew}/u;
const BUG = "Unexpected (a bug)";

describe("error texts", () => {
  it.each(samples.map((s) => [`${s.area}: ${s.when}`, s] as const))("%s", (_, s) => {
    const en = inLanguage("en", s.text);
    const he = inLanguage("he", s.text);
    expect(en.trim()).not.toBe("");
    expect(he).toMatch(HEBREW);
    expect(he).not.toBe(en);
    if (s.area === BUG) {
      expect(en).toContain("Something went wrong");
    } else {
      expect(en).not.toContain("Something went wrong");
      // No pattern letters, Onshape ids, server codes or HTTP words for people.
      expect(en).not.toMatch(/AABB|CDEF|[0-9a-f]{24}|[A-Z]{3,}_[A-Z_]+|\b(?:4\d\d|5\d\d)\b|HTTP|payload|record/);
    }
  });

  it("covers every catalog-number rule", () => {
    expect(samples.filter((s) => s.when.startsWith('Rule "') && s.area.startsWith("Catalog")).length).toBe(14);
  });
});
