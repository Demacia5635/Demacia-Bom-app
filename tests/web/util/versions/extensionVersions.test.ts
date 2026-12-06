import { describe, expect, it } from "vitest";
import { extensionVersionLabel, latestExtensionVersion } from "../../../../web/util/versions/extensionVersions";

describe("extensionVersionLabel", () => {
  it("always shows one version, the newest, even when the browsers differ", () => {
    expect(extensionVersionLabel({ version: "5.0.0", chrome: "5.0.0", firefox: "5.1.0" })).toBe("extension 5.1.0");
    expect(extensionVersionLabel({ version: "6.1.0", chrome: "6.1.0", firefox: "6.0.0" })).toBe("extension 6.1.0");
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

describe("latestExtensionVersion", () => {
  it("compares versions as numbers, not text", () => {
    expect(latestExtensionVersion({ version: "5.9.0", firefox: "5.10.0" })).toBe("5.10.0");
    expect(latestExtensionVersion({ chrome: "6.0.10", firefox: "6.0.9" })).toBe("6.0.10");
  });

  it("takes whichever field is newest", () => {
    expect(latestExtensionVersion({ version: "5.0.0", chrome: "6.0.0" })).toBe("6.0.0");
    expect(latestExtensionVersion({ firefox: "6.0.0" })).toBe("6.0.0");
    expect(latestExtensionVersion(null)).toBeUndefined();
  });
});
