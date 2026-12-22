import { describe, expect, it } from "vitest";
import { topNumberToWrite } from "../../../../../extension/panel/bom/publish/topNumber";

// Publish BOM writes the top assembly's own number to Onshape (the user's rule, 2026-12-22).
describe("the top assembly's number on Publish", () => {
  it("is written when it differs from Onshape's, in a workspace", () => {
    expect(topNumberToWrite(" 9901-1000 ", { wvmType: "w" }, "")).toBe("9901-1000");
    expect(topNumberToWrite("9901-1000", { wvmType: "w" }, "9901-2000")).toBe("9901-1000");
  });

  it("isn't sent when it's the same, empty, or the tab is a version or microversion", () => {
    expect(topNumberToWrite("9901-1000", { wvmType: "w" }, " 9901-1000")).toBeNull();
    expect(topNumberToWrite("  ", { wvmType: "w" }, "9901-1000")).toBeNull();
    expect(topNumberToWrite("9901-1000", { wvmType: "v" }, "")).toBeNull();
    expect(topNumberToWrite("9901-1000", { wvmType: "m" }, "")).toBeNull();
  });
});
