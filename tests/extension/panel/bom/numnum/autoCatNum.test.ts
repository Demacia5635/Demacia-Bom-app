import { afterEach, describe, expect, it } from "vitest";
import { canUseNumNum } from "../../../../../extension/panel/bom/numnum/numNumPlan";
import { tNumNum } from "../../../../../extension/panel/i18n/texts/numNum";
import { setLanguage } from "../../../../../extension/panel/i18n/language";

afterEach(() => setLanguage("en"));

describe("AutoCATNUM (DEMO), the code's NumNum (the user's rule, 2026-12-22)", () => {
  it("every signed-in team member gets it, not only the admin", () => {
    expect(canUseNumNum({ user: { role: "user", name: "Dana" } })).toBe(true);
    expect(canUseNumNum({ user: { role: "admin", name: "Admin" } })).toBe(true);
    expect(canUseNumNum({ user: { name: "No role" } })).toBe(true);
  });

  it("not before signing in", () => {
    expect(canUseNumNum(null)).toBe(false);
    expect(canUseNumNum(undefined)).toBe(false);
  });

  it("is named AutoCATNUM (DEMO) in both languages, and says it's a demo", () => {
    for (const lang of ["en", "he"] as const) {
      setLanguage(lang);
      expect(tNumNum("button")).toBe("AutoCATNUM (DEMO)");
      expect(tNumNum("title")).toContain("AutoCATNUM (DEMO)");
      expect(tNumNum("buttonTitle")).not.toMatch(/admin|מנהל/i);
    }
    setLanguage("en");
    expect(tNumNum("demoHint")).toBe("This is a demo: the numbers it suggests might not be 100% accurate. Check them before you apply.");
    setLanguage("he");
    expect(tNumNum("demoHint")).toBe("זו גרסת הדגמה: המספרים שהיא מציעה עלולים לא להיות מדויקים ב-100%. בדקו אותם לפני שמחילים.");
  });

  it("no text a person sees says NumNum any more", () => {
    for (const lang of ["en", "he"] as const) {
      setLanguage(lang);
      for (const key of ["button", "buttonTitle", "title", "intro", "demoHint"] as const) expect(tNumNum(key)).not.toMatch(/NumNum/);
    }
  });
});
