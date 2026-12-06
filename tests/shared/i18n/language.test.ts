import { beforeEach, describe, expect, it, vi } from "vitest";

// A small in-memory localStorage and <html> (the tests run without a browser).
const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
});
const html: { lang?: string; dir?: string } = {};
vi.stubGlobal("document", { documentElement: html });

/** A fresh copy of the module (it keeps the language in memory). */
const load = async () => {
  vi.resetModules();
  return import("../../../shared/i18n/language");
};

beforeEach(() => {
  store.clear();
  delete html.lang;
  delete html.dir;
});

describe("language", () => {
  it("is English until picked, then remembers the pick", async () => {
    const a = await load();
    expect(a.getLanguage()).toBe("en");
    a.setLanguage("he");
    expect(store.get(a.LANGUAGE_KEY)).toBe("he");
    const b = await load();
    expect(b.getLanguage()).toBe("he");
  });

  it("sets <html> lang and dir: right-to-left for Hebrew", async () => {
    const { setLanguage, isRtl } = await load();
    setLanguage("he");
    expect(html).toEqual({ lang: "he", dir: "rtl" });
    expect(isRtl()).toBe(true);
    setLanguage("en");
    expect(html).toEqual({ lang: "en", dir: "ltr" });
    expect(isRtl()).toBe(false);
  });

  it("tells subscribers, until they unsubscribe", async () => {
    const { setLanguage, subscribeLanguage } = await load();
    const seen: string[] = [];
    const stop = subscribeLanguage((l) => seen.push(l));
    setLanguage("he");
    stop();
    setLanguage("en");
    expect(seen).toEqual(["he"]);
  });

  it("ignores a stored value that isn't a language", async () => {
    store.set("demacia-bom:language", "fr");
    const { getLanguage } = await load();
    expect(getLanguage()).toBe("en");
  });
});

describe("createTranslator", () => {
  it("uses the language at call time, with {name} values", async () => {
    const { createTranslator, setLanguage } = await load();
    const t = createTranslator({ hi: "Hello, {name}" }, { hi: "שלום, {name}" });
    expect(t("hi", { name: "Dana" })).toBe("Hello, Dana");
    setLanguage("he");
    expect(t("hi", { name: "Dana" })).toBe("שלום, Dana");
  });

  it("falls back to English for a missing or empty Hebrew text, then to the key", async () => {
    const { createTranslator, setLanguage } = await load();
    setLanguage("he");
    const t = createTranslator({ a: "A", b: "B", c: "" }, { a: "", b: undefined as unknown as string, c: "" });
    expect(t("a")).toBe("A");
    expect(t("b")).toBe("B");
    expect(t("c")).toBe("c");
  });

  it("leaves unknown {placeholders} as they are", async () => {
    const { fillIn } = await load();
    expect(fillIn("{n} of {total}", { n: 2 })).toBe("2 of {total}");
  });

  it("keeps a value whole inside the other direction's sentence", async () => {
    const { isolate, defineStrings, setLanguage } = await load();
    const s = defineStrings({ clear: "Clear filter from “{label}”" }, { clear: "ניקוי הסינון מ„{label}”" });
    setLanguage("he");
    expect(s.t("clear", { label: isolate("Name") })).toBe("ניקוי הסינון מ„⁨Name⁩”");
  });
});
