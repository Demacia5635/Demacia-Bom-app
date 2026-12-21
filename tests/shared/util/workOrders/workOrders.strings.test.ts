import { beforeEach, describe, expect, it, vi } from "vitest";

// A small in-memory localStorage and <html> (the tests run without a browser).
const store = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, String(v)),
  removeItem: (k: string) => void store.delete(k),
});
vi.stubGlobal("document", { documentElement: {} });

const { setLanguage } = await import("../../../../shared/i18n/language");
const { cncProblemText, englishOptionLabel, OPTION_KEYS, optionLabel } = await import("../../../../shared/util/workOrders/workOrders.strings");
const { BOUGHT_STATUSES, MADE_STATUSES, MANUFACTURING_METHODS, PRIORITIES } = await import("../../../../shared/util/workOrders/workOrderOptions");
const { cncMergeCheck } = await import("../../../../shared/util/workOrders/cncRules");

const ALL = [...new Set([...MANUFACTURING_METHODS, ...PRIORITIES, ...MADE_STATUSES, ...BOUGHT_STATUSES])];

beforeEach(() => {
  store.clear();
  setLanguage("en");
});

describe("optionLabel", () => {
  it("every stored choice has a label", () => {
    for (const value of ALL) expect(Object.hasOwn(OPTION_KEYS, value), value).toBe(true);
  });

  it("shows the stored value itself in English, except the renamed ones (#52–#56)", () => {
    const RENAMED: Record<string, string> = {
      "Externally produced": "Outsourced",
      "In Planning": "In Design",
      "Manufacturing approved": "Production approved",
      "In manufacturing": "In production",
      "Finished Manufacturing": "Finished",
    };
    for (const value of ALL) expect(optionLabel(value)).toBe(RENAMED[value] ?? value);
    // The made status "Finished Manufacturing" and the bought "Finished" stay apart in Hebrew.
    setLanguage("he");
    expect(optionLabel("Finished Manufacturing")).toBe("הושלם");
    expect(optionLabel("Finished")).toBe("הסתיים");
    expect(englishOptionLabel("In Planning")).toBe("In Design");
  });

  it("shows Hebrew in Hebrew", () => {
    setLanguage("he");
    expect(optionLabel("In manufacturing")).toBe("בייצור");
    expect(optionLabel("To buy")).toBe("לקנות");
    expect(optionLabel("High")).toBe("גבוהה");
    expect(optionLabel("Milled")).toBe("כרסום");
    expect(optionLabel("CNC")).toBe("CNC");
    for (const value of ALL) expect(optionLabel(value).trim(), value).not.toBe("");
  });

  it("gives unknown values back unchanged", () => {
    setLanguage("he");
    expect(optionLabel("Something else")).toBe("Something else");
    expect(optionLabel("")).toBe("");
    expect(optionLabel("toString")).toBe("toString");
  });
});

describe("cncProblemText", () => {
  const part = (material: string, size = "3 × 50 × 150 mm") => ({ material, size });
  const cases = [
    [part("Aluminum")],
    [part("Steel"), part("Steel")],
    [part("Aluminum"), part("Polycarbonate")],
    [part("Aluminum", ""), part("Aluminum")],
    [part("Aluminum", "4 × 50 × 150 mm"), part("Aluminum")],
  ];

  it("is the server's English reason in English, and Hebrew in Hebrew", () => {
    for (const rows of cases) {
      const result = cncMergeCheck(rows);
      if (result.ok) throw new Error("expected a failure");
      // (The tests' tsconfig isn't strict, so `ok` doesn't narrow the type.)
      const check = result as Extract<typeof result, { ok: false }>;
      setLanguage("en");
      expect(cncProblemText(check.problem)).toBe(check.reason);
      setLanguage("he");
      expect(cncProblemText(check.problem)).not.toBe(check.reason);
    }
  });
});
