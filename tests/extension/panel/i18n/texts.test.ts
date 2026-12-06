import { afterEach, describe, expect, it, vi } from "vitest";

// Telemetry (reached through the imports) listens for the page closing: give it a stand-in.
(globalThis as { addEventListener?: unknown }).addEventListener ??= () => {};

// Every dictionary in i18n/texts/ registers itself when loaded.
const modules = import.meta.glob("../../../../extension/panel/i18n/texts/*.ts", { eager: true });
const { allDictionaries, texts, counted } = await import("../../../../extension/panel/i18n/texts");
const { setLanguage } = await import("../../../../shared/i18n/language");

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
const HEBREW = /[֐-׿]/;

describe("the panel's dictionaries", () => {
  it("are all loaded", () => {
    expect(Object.keys(modules).length).toBeGreaterThan(0);
    expect(allDictionaries.length).toBeGreaterThanOrEqual(Object.keys(modules).length);
  });

  for (const { name, pairs } of allDictionaries) {
    describe(name, () => {
      for (const [key, [en, he]] of Object.entries(pairs)) {
        it(`${key}: both languages, the same placeholders`, () => {
          expect(en.trim(), `${name}.${key} English`).not.toBe("");
          expect(he.trim(), `${name}.${key} Hebrew`).not.toBe("");
          expect(placeholders(he), `${name}.${key} placeholders`).toEqual(placeholders(en));
          // Hebrew words, unless the text is only a name/number/symbol kept as is.
          if (/[A-Za-z]{3}/.test(en.replace(/\{\w+\}/g, ""))) expect(he, `${name}.${key} is Hebrew`).toMatch(HEBREW);
        });
      }
    });
  }
});

describe("texts()", () => {
  afterEach(() => setLanguage("en"));
  const t = texts({ hi: ["Hello {name}", "שלום {name}"], one: ["{n} part", "חלק אחד"], many: ["{n} parts", "{n} חלקים"] }, "test");

  it("follows the language at call time", () => {
    expect(t("hi", { name: "Dana" })).toBe("Hello Dana");
    setLanguage("he");
    expect(t("hi", { name: "Dana" })).toBe("שלום Dana");
    expect(counted(t, 1, "one", "many")).toBe("חלק אחד");
    expect(counted(t, 3, "one", "many")).toBe("3 חלקים");
  });

  it("puts the page right to left in Hebrew and back", () => {
    const html: { lang?: string; dir?: string } = {};
    vi.stubGlobal("document", { documentElement: html });
    setLanguage("he");
    expect(document.documentElement.dir).toBe("rtl");
    expect(document.documentElement.lang).toBe("he");
    setLanguage("en");
    expect(document.documentElement.dir).toBe("ltr");
    vi.unstubAllGlobals();
  });
});
