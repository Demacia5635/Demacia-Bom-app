import { describe, expect, it } from "vitest";
import { newerBuild, urlForBuild } from "../../../../extension/panel/app/panelUpdate";
import { panelUrlFor } from "../../../../extension/chrome/shell/panelUrl";

describe("the hosted panel's new-version check", () => {
  it("compares the build only", () => {
    expect(newerBuild("abc-1", { version: "3.1.1", build: "abc-1" })).toBeNull();
    expect(newerBuild("abc-1", { version: "3.1.1", build: "def-2" })).toBe("def-2");
    expect(newerBuild("abc-1", { version: "9.9.9", build: "abc-1" })).toBeNull(); // a version alone isn't a new build
  });

  it("does nothing when a build is unknown (bundled panels, an old version.json)", () => {
    expect(newerBuild("", { build: "def-2" })).toBeNull();
    expect(newerBuild("abc-1", { version: "3.1.1" })).toBeNull();
    expect(newerBuild("abc-1", null)).toBeNull();
  });

  it("reloads to the new build's URL, keeping the tab", () => {
    expect(urlForBuild("https://x.io/panel/?tab=5&build=abc-1", "def-2")).toBe("https://x.io/panel/?tab=5&build=def-2");
  });
});

describe("the shell's panel URL", () => {
  it("asks for the deployed build, so a cached old index.html isn't used", () => {
    expect(panelUrlFor("https://x.io/panel/", 7, "def-2")).toBe("https://x.io/panel/?tab=7&build=def-2");
    expect(panelUrlFor("https://x.io/panel/", null, undefined)).toMatch(/^https:\/\/x\.io\/panel\/\?build=t\d+$/);
  });
});
