import { describe, expect, it } from "vitest";
import { inLanguage } from "../../../../../shared/i18n/language";
import { healthProblemText, healthTitle } from "../../../../../web/pages/admin/health/healthText";
import { healthSections, type HealthReply } from "../../../../../web/pages/admin/health/healthGroups";

const plain = (s: string) => s.replace(/[⁨⁩]/g, "");

describe("healthProblemText", () => {
  it("shows the server's message without a textKey, or with one the website doesn't know", () => {
    expect(healthProblemText({ message: "Old text" })).toBe("Old text");
    expect(healthProblemText({ message: "Old text", textKey: "SOMETHING_NEW", vars: {} })).toBe("Old text");
  });

  it("writes a plain code's line in both languages", () => {
    const p = { message: "A BOM lists this part, but it isn't saved. Publish the BOM again.", textKey: "PART_MISSING", vars: {} };
    expect(inLanguage("en", () => healthProblemText(p))).toBe("An assembly lists this part, but it isn't saved. Publish the BOM again.");
    expect(inLanguage("he", () => healthProblemText(p))).toBe("מכלול מפרט את החלק הזה, אבל הוא לא שמור. פרסמו את הבום שוב.");
  });

  it("fills in the values of the clash lines", () => {
    const dup = { message: "", textKey: "CATALOG_NUMBER_DUPLICATE", vars: { catalogNumber: "2603-1000", count: "2" } };
    expect(plain(inLanguage("en", () => healthProblemText(dup)))).toBe("Catalog No. 2603-1000 is used by 2 assemblies.");
    expect(plain(inLanguage("he", () => healthProblemText(dup)))).toBe("המק״ט 2603-1000 משמש 2 מכלולים.");
    const names = { message: "", textKey: "ASSEMBLY_NAME_DUPLICATE", vars: { count: "2", parent: "Drive", name: "Pod" } };
    expect(plain(inLanguage("en", () => healthProblemText(names)))).toBe('2 assemblies in Drive have no Catalog No. and the same name "Pod".');
  });

  it("lists each source once, with its kind translated", () => {
    const p = { message: "", textKey: "ASSEMBLY_IN_TWO_WORKSPACES", vars: { count: "2", sourceKinds: "workspace|version|workspace", sourceIDs: "3f9c1a|b72e04|3f9c1a" } };
    expect(plain(inLanguage("en", () => healthProblemText(p)))).toBe("Saved from 2 sources: workspace 3f9c1a, version b72e04.");
    expect(plain(inLanguage("he", () => healthProblemText(p)))).toBe("נשמר מ־2 מקורות: סביבת עבודה 3f9c1a, גרסה b72e04.");
  });

  it("writes catalog problems with the shared catalog texts", () => {
    const p = { message: "English", textKey: "catalog.notNumber", vars: { number: "9901-12O3" } };
    expect(plain(inLanguage("he", () => healthProblemText(p)))).toContain("9901-12O3");
    expect(inLanguage("he", () => healthProblemText(p))).not.toBe("English");
    expect(healthProblemText({ ...p, textKey: "catalog.noSuchCode" })).toBe("English");
  });
});

describe("healthTitle", () => {
  it("titles a known code in the language shown, and leaves unknown codes to the server", () => {
    expect(inLanguage("he", () => healthTitle("MISSING_MATERIAL"))).toBe("חסר חומר");
    expect(inLanguage("en", () => healthTitle("CATALOG_NUMBER_INVALID"))).toBe("Catalog No. breaks the numbering rules");
    expect(healthTitle("SOMETHING_NEW")).toBeUndefined();
  });

  it("is used by the sections, with the shown line as the shared message and in the filter", () => {
    const reply: HealthReply = {
      generatedAt: "",
      codeTitles: { MISSING_MATERIAL: "Server title" },
      problems: [
        { code: "MISSING_MATERIAL", severity: "warning", message: "Old", textKey: "MISSING_MATERIAL", vars: {}, records: [{ kind: "part", id: "a" }] },
        { code: "MISSING_MATERIAL", severity: "warning", message: "Old", textKey: "MISSING_MATERIAL", vars: {}, records: [{ kind: "part", id: "b" }] },
      ],
    };
    const texts = { text: healthProblemText, title: healthTitle };
    const [s] = inLanguage("he", () => healthSections(reply, "", texts));
    expect(s.title).toBe("חסר חומר");
    expect(s.sharedMessage).toBe("פקודות עבודה צריכות חומר לחלקים מיוצרים.");
    expect(inLanguage("he", () => healthSections(reply, "חומר", texts))[0].problems).toHaveLength(2);
  });
});
