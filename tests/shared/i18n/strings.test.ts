import { describe, expect, it } from "vitest";

/**
 * Every area's texts (`<area>.strings.ts`, exporting `strings` from
 * defineStrings): both languages have every key, none empty, with the same
 * {placeholders}.
 */
type Strings = { en: Record<string, string>; he: Record<string, string> };
const files = import.meta.glob<{ strings: Strings }>(["../../../web/**/*.strings.ts", "../../../shared/**/*.strings.ts", "../../../extension/**/*.strings.ts"], { eager: true });

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("strings files", () => {
  it("are found", () => {
    expect(Object.keys(files).length).toBeGreaterThan(0);
  });

  for (const [file, mod] of Object.entries(files)) {
    const name = file.replace(/^(\.\.\/)+/, "");
    it(`${name}: every key in both languages, same placeholders`, () => {
      const { en, he } = mod.strings;
      expect(Object.keys(he).sort()).toEqual(Object.keys(en).sort());
      for (const key of Object.keys(en)) {
        expect(en[key].trim(), `${name} en.${key}`).not.toBe("");
        expect(he[key]?.trim(), `${name} he.${key}`).not.toBe("");
        expect(placeholders(he[key]), `${name} {…} in ${key}`).toEqual(placeholders(en[key]));
      }
    });
  }
});
