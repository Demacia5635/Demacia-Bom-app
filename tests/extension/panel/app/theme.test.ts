import { beforeEach, describe, expect, it } from "vitest";

// The panel stores its choice in localStorage: a stand-in.
const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};
const { readThemePreference, resolveTheme } = await import("../../../../extension/panel/app/theme");

describe("panel theme choice", () => {
  beforeEach(() => store.clear());

  it("keeps a choice saved by the old light/dark switch", () => {
    store.set("demacia-bom:theme", "light");
    expect(readThemePreference()).toBe("light");
    store.set("demacia-bom:theme", "dark");
    expect(readThemePreference()).toBe("dark");
  });

  it("reads the new themes", () => {
    store.set("demacia-bom:theme", "ocean");
    expect(readThemePreference()).toBe("ocean");
  });

  it("never chosen (or unknown): follows the browser", () => {
    expect(readThemePreference()).toBe("auto");
    store.set("demacia-bom:theme", "paper");
    expect(readThemePreference()).toBe("auto");
    expect(resolveTheme("auto", true)).toBe("light");
    expect(resolveTheme("auto", false)).toBe("dark");
    expect(resolveTheme("midnight", true)).toBe("midnight");
  });
});
