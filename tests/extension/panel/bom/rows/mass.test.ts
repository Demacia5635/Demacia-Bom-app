import { describe, expect, it } from "vitest";
import { gramsCell, kgToGrams } from "../../../../../extension/panel/bom/rows/mass";
import { massKg } from "../../../../../extension/panel/bom/load/onshapeBom";

describe("the BOM's Mass in grams", () => {
  it("shows stored kilograms as grams, rounded like the website", () => {
    expect(kgToGrams(0.004)).toBe(4);
    expect(kgToGrams(0.012058)).toBe(12);
    expect(kgToGrams(0.00423)).toBe(4.2);
    expect(kgToGrams(1.25)).toBe(1250);
    expect(kgToGrams(0)).toBe(0);
    expect(gramsCell("0.047")).toBe("47");
    expect(gramsCell(1.25)).toBe("1,250");
    expect(gramsCell(0)).toBe("");
  });
});

describe("Onshape's BOM Mass cell, in kilograms", () => {
  it("reads the unit Onshape shows it in", () => {
    expect(massKg("12.058 g")).toBeCloseTo(0.012058, 9); // the M10 nut saved as 12,058 g
    expect(massKg("0.012 kg")).toBeCloseTo(0.012, 9);
    expect(massKg("250 mg")).toBeCloseTo(0.00025, 9);
    expect(massKg("1 lb")).toBeCloseTo(0.45359237, 9);
    expect(massKg("2 oz")).toBeCloseTo(0.05669905, 7);
    expect(massKg("1,250 g")).toBeCloseTo(1.25, 9);
    expect(massKg({ value: "12.058 g" })).toBeCloseTo(0.012058, 9);
    expect(massKg({ value: 12.058, units: "gram" })).toBeCloseTo(0.012058, 9);
    expect(massKg({ displayName: "0.5 lbm" })).toBeCloseTo(0.226796185, 9);
  });
  it("keeps a bare number (or an unknown unit) as kilograms, and junk as 0", () => {
    expect(massKg(0.004)).toBe(0.004);
    expect(massKg("0.004")).toBe(0.004);
    expect(massKg("0.004 xyz")).toBe(0.004);
    expect(massKg("")).toBe(0);
    expect(massKg(undefined)).toBe(0);
    expect(massKg("n/a")).toBe(0);
  });
});
