import { describe, expect, it } from "vitest";
import { catalogLevelOf, catalogRangeOf, parseCatalogNumber } from "../../../../shared/util/parts/catalogNumbers";

const p = (n: string) => {
  const parsed = parseCatalogNumber(n);
  if (!parsed) throw new Error(`not a catalog number: ${n}`);
  return parsed;
};

describe("catalog number helpers", () => {
  it("parses AABB-CDEF and refuses anything else", () => {
    expect(parseCatalogNumber(" 9901-1203 ")).toEqual({ text: "9901-1203", aa: 99, aabb: "9901", digits: [1, 2, 0, 3] });
    expect(parseCatalogNumber("9901-120")).toBeNull();
    expect(parseCatalogNumber("MCM-98541A123")).toBeNull();
  });

  it("gives the assembly level", () => {
    expect(catalogLevelOf(p("9901-0000"))).toBe(0);
    expect(catalogLevelOf(p("9901-1000"))).toBe(1);
    expect(catalogLevelOf(p("9901-1100"))).toBe(2);
    expect(catalogLevelOf(p("9901-1110"))).toBe(3);
  });

  it("gives the numbers an assembly owns", () => {
    const pod = catalogRangeOf(p("9901-1100"), 2, []);
    expect(pod.describe).toBe("9901-11xx");
    expect(pod.contains(p("9901-1112"))).toBe(true);
    expect(pod.contains(p("9901-1200"))).toBe(false);
    expect(pod.contains(p("9902-1112"))).toBe(false);

    // Level 3 also owns the skipped E values up to the next sibling.
    const hub = catalogRangeOf(p("9901-1110"), 3, [1, 4]);
    expect(hub.describe).toBe("9901-111x to 9901-113x");
    expect(hub.contains(p("9901-1135"))).toBe(true);
    expect(hub.contains(p("9901-1140"))).toBe(false);
  });
});
