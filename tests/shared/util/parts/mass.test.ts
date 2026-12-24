import { describe, expect, it } from "vitest";
import { formatGrams, kgToGrams } from "../../../../shared/util/parts/mass";

describe("mass in grams", () => {
  it("shows stored kilograms as grams, rounded sensibly", () => {
    expect(kgToGrams(0.004)).toBe(4); // an M5 screw
    expect(kgToGrams(0.00423)).toBe(4.2);
    expect(kgToGrams(0.0784)).toBe(78);
    expect(kgToGrams(1.25)).toBe(1250);
    expect(kgToGrams(0.30000000000000004)).toBe(300);
    expect(kgToGrams(0)).toBe(0);
    expect(kgToGrams(undefined)).toBe(0);
  });

  it("formats with a unit, empty when not set", () => {
    expect(formatGrams(0.004)).toBe("4 g");
    expect(formatGrams(1.25)).toBe("1,250 g");
    expect(formatGrams(0)).toBe("");
  });
});

describe("one formatting for the website and the panel", () => {
  it("the website's web/util/mass is the shared one", async () => {
    const web = await import("../../../../web/util/mass");
    expect(web.kgToGrams).toBe(kgToGrams);
    expect(web.formatGrams).toBe(formatGrams);
  });

  it("a gram figure saved as kilograms shows 1000× too big (the 12058 g nut): the display converts once", () => {
    expect(kgToGrams(12.058)).toBe(12058);
    expect(kgToGrams(0.012058)).toBe(12);
  });
});
