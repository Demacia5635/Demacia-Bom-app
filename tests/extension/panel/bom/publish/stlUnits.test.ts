import { describe, expect, it } from "vitest";
import { isOldStl, savedStlUnits, stlUnitsToSend } from "../../../../../extension/panel/bom/publish/stlUnits";

describe("STL units marker", () => {
  it("reads only \"mm\" from a record (anything else: before the fix)", () => {
    expect(savedStlUnits({ stlUnits: "mm" })).toBe("mm");
    for (const r of [{}, { stlUnits: "" }, { stlUnits: "inch" }, { stlUnits: 1 }, null, undefined]) expect(savedStlUnits(r)).toBeUndefined();
  });

  it("an STL without the marker is an old (metre) one; no STL is neither", () => {
    expect(isOldStl({ stlLink: "x" })).toBe(true);
    expect(isOldStl({ stlLink: "x", stlUnits: "mm" })).toBe(false);
    expect(isOldStl({})).toBe(false);
    expect(isOldStl(undefined)).toBe(false);
  });

  it("sends \"mm\" only with an STL that has it", () => {
    expect(stlUnitsToSend({ stlLink: "x", stlUnits: "mm" })).toBe("mm");
    expect(stlUnitsToSend({ stlLink: "x" })).toBe("");
    expect(stlUnitsToSend({ stlLink: "", stlUnits: "mm" })).toBe("");
  });
});
