import { describe, expect, it } from "vitest";
import { extensionVersionLabel } from "../../../../src/website/util/versions/extensionVersions";

describe("extensionVersionLabel", () => {
  it("names each browser when their versions differ", () => {
    expect(extensionVersionLabel({ version: "5.0.0", chrome: "5.0.0", firefox: "5.1.0" })).toBe("extension Chrome 5.0.0 / Firefox 5.1.0");
  });

  it("shows one version when both browsers match", () => {
    expect(extensionVersionLabel({ version: "6.0.0", chrome: "6.0.0", firefox: "6.0.0" })).toBe("extension 6.0.0");
  });

  it("works with the older file (only `version`)", () => {
    expect(extensionVersionLabel({ version: "5.0.0" })).toBe("extension 5.0.0");
  });

  it("is empty when nothing is known", () => {
    expect(extensionVersionLabel(null)).toBe("");
    expect(extensionVersionLabel({})).toBe("");
  });
});
