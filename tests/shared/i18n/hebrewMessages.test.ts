import { beforeEach, describe, expect, it, vi } from "vitest";

// A small in-memory localStorage (the tests run without a browser).
const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
});

/** Fresh modules (the language and the admin's name are kept in memory). */
const load = async () => {
  vi.resetModules();
  const language = await import("../../../shared/i18n/language");
  const friendly = await import("../../../shared/util/api/friendlyError");
  const { ApiRequestError } = await import("../../../shared/util/api/ApiService");
  return { ...language, ...friendly, ApiRequestError };
};

beforeEach(() => store.clear());

describe("friendlyError in Hebrew", () => {
  it("follows the language at call time, with the admin's name", async () => {
    const m = await load();
    m.setAdminName("Dana Levi");
    expect(m.unexpectedMessage()).toBe("Something went wrong. Take a screenshot of this and send it to Dana Levi.");
    m.setLanguage("he");
    expect(m.unexpectedMessage()).toBe("משהו השתבש. צלמו את המסך ושלחו לDana Levi.");
  });

  it("has a Hebrew fallback for the admin, and keeps the technical line in English", async () => {
    const m = await load();
    m.setLanguage("he");
    expect(m.adminName()).toBe("מנהל האתר בקבוצה");
    const d = m.describeError(new m.ApiRequestError("boom", 500, { code: "INTERNAL" }), "Saving a part", { page: "#/bom/1" });
    expect(d.message).toBe("משהו השתבש. צלמו את המסך ושלחו למנהל האתר בקבוצה.");
    expect(d.detail).toBe("500 INTERNAL · Saving a part · #/bom/1");
  });

  it("says the server's problems in Hebrew, and keeps the app's own message", async () => {
    const m = await load();
    m.setLanguage("he");
    expect(m.describeError(new m.ApiRequestError("Not signed in.", 401)).message).toBe("Not signed in.");
    expect(m.describeError(new m.ApiRequestError("Sign in with Google.", 401, { code: "SIGN_IN_REQUIRED" })).message).toBe("צריך להתחבר כדי לעשות את זה. התחברו עם חשבון Google של הקבוצה ונסו שוב.");
    expect(m.describeError(new m.ApiRequestError("", 503, { code: "DEPLOYING" })).message).toBe("השרת עולה או מתעדכן. חכו דקה ונסו שוב.");
  });
});
