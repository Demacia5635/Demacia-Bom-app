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

  it("keeps the English of Hebrew texts for telemetry: whole, nested and joined", async () => {
    const { defineStrings, setLanguage, toEnglish, rememberEnglish } = await load();
    const s = defineStrings(
      { failed: "Saving failed: {why}", busy: "The server is busy.", ok: "OK" },
      { failed: "השמירה נכשלה: {why}", busy: "השרת עמוס.", ok: "אישור" }
    );
    setLanguage("he");
    const busy = s.t("busy");
    const failed = s.t("failed", { why: busy });
    expect(failed).toBe("השמירה נכשלה: השרת עמוס.");
    expect(toEnglish(failed)).toBe("Saving failed: The server is busy.");
    expect(toEnglish(`${busy} ${s.t("failed", { why: "Bad catalog number" })}`)).toBe("The server is busy. Saving failed: Bad catalog number");
    // Short texts only as a whole.
    expect(toEnglish(s.t("ok"))).toBe("OK");
    expect(toEnglish("לחצו אישור")).toBe("לחצו אישור");
    // English shown: nothing to record.
    setLanguage("en");
    expect(toEnglish(s.t("busy"))).toBe("The server is busy.");
    // The newest 500 are kept.
    for (let i = 0; i < 501; i++) rememberEnglish(`טקסט ארוך מספר ${i}`, `long text ${i}`);
    expect(toEnglish("טקסט ארוך מספר 0")).toBe("טקסט ארוך מספר 0");
    expect(toEnglish("טקסט ארוך מספר 500")).toBe("long text 500");
  });

  it("toEnglish: text with no Hebrew comes back as it is, and texts recorded later are found", async () => {
    const { toEnglish, rememberEnglish } = await load();
    expect(toEnglish("")).toBe("");
    expect(toEnglish("9901-1234 · Bracket")).toBe("9901-1234 · Bracket");
    rememberEnglish("השרת עמוס כרגע.", "The server is busy right now.");
    expect(toEnglish("שגיאה: השרת עמוס כרגע.")).toBe("שגיאה: The server is busy right now.");
    // Recorded after the first lookup: still replaced (the sorted parts are rebuilt).
    rememberEnglish("השמירה נכשלה:", "Saving failed:");
    expect(toEnglish("השמירה נכשלה: השרת עמוס כרגע.")).toBe("Saving failed: The server is busy right now.");
    // Recorded again (same texts): still found.
    rememberEnglish("השרת עמוס כרגע.", "The server is busy right now.");
    expect(toEnglish("השמירה נכשלה: השרת עמוס כרגע.")).toBe("Saving failed: The server is busy right now.");
  });
});
