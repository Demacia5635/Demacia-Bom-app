import { describe, expect, it, vi } from "vitest";
import { canWriteNumbers, isPartOf, numberChanges, onshapeNumberOf, withOnshapeNumber, writeNumber } from "../../../../extension/panel/partStudio/onshapeNumbers";
import { withChangeTracking } from "../../../../extension/panel/bom/rows/rowRules";
import { testRow } from "../bom/rows/testRows";

// A card's number goes to Onshape right away on the Part Studio page (the user's rule, 2026-12-22).
const key = { documentID: "d".repeat(24), wvmType: "w", wvmID: "w".repeat(24), elementID: "e".repeat(24) };
const part = (fields: Parameters<typeof testRow>[0] = {}) => withChangeTracking(testRow({ catalogNumber: "2603-1101", ...fields }), null);

describe("where it can write", () => {
  it("a workspace only; only a part of the Part Studio shown now", () => {
    expect(canWriteNumbers(key)).toBe(true);
    expect(canWriteNumbers({ ...key, wvmType: "v" })).toBe(false);
    expect(canWriteNumbers({ ...key, wvmType: "m" })).toBe(false);
    expect(canWriteNumbers(null)).toBe(false);
    expect(isPartOf(part(), key)).toBe(true);
    expect(isPartOf(part({ elementID: "f".repeat(24) }), key)).toBe(false);
    expect(isPartOf(part({ documentID: "a".repeat(24) }), key)).toBe(false);
    expect(isPartOf(part({ wvmType: "v" }), { ...key, wvmType: "v" })).toBe(false);
  });
});

describe("what it writes", () => {
  it("only rows whose number changed, and not locked ones", () => {
    const before = [part({ id: "a" }), part({ id: "b" }), part({ id: "s", partType: "purchased" })];
    const after = [{ ...before[0], catalogNumber: "2603-1102" }, before[1], { ...before[2], catalogNumber: "x" }];
    expect([...numberChanges(before, after)]).toEqual([["a", "2603-1102"]]);
  });

  it("the Part number only, by the part's own route; nothing when the page moved on or Onshape has it", async () => {
    const write = vi.fn(async () => ({}));
    const row = part({ entityID: "J/D" });
    expect(await writeNumber(row, "2603-1102", () => true, write)).toBe("written");
    expect(write).toHaveBeenCalledWith(key, "J/D", { catalogNumber: "2603-1102" });
    expect(await writeNumber(row, "2603-1102", () => false, write)).toBe("skipped");
    expect(await writeNumber(row, "2603-1101", () => true, write)).toBe("skipped");
    expect(write).toHaveBeenCalledTimes(1);
  });

  it("a failed write throws (the page keeps the edit and says why)", async () => {
    await expect(writeNumber(part(), "2603-1102", () => true, async () => Promise.reject(new Error("403")))).rejects.toThrow("403");
  });
});

describe("after a write", () => {
  it("Onshape has it (Publish won't write it again); for the database it's still an edit", () => {
    const saved = withChangeTracking(testRow({ source: "db", catalogNumber: "2603-1101" }), { catalogNumber: "2603-1101" } as never);
    const edited = { ...saved, catalogNumber: "2603-1102" };
    const written = withOnshapeNumber(edited, "2603-1102");
    expect(onshapeNumberOf(written)).toBe("2603-1102");
    expect(written.modified).toContain("catalogNumber");
  });
});
