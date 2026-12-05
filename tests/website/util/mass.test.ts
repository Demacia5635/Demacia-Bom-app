import { describe, expect, it } from "vitest";
import { formatGrams, gramsToKg, kgToGrams } from "../../../src/website/util/mass";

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

  it("saves grams typed on the website back as kilograms", () => {
    expect(gramsToKg(4)).toBe(0.004);
    expect(gramsToKg(12.5)).toBe(0.0125);
    expect(gramsToKg(1250)).toBe(1.25);
    expect(gramsToKg(0)).toBe(0);
  });

  it("round-trips a typed value", () => {
    expect(kgToGrams(gramsToKg(78))).toBe(78);
    expect(kgToGrams(gramsToKg(4.2))).toBe(4.2);
  });
});
