import { describe, expect, it } from "vitest";
import { panelBuildId } from "../../build/vite.panel.config";

describe("panelBuildId (the hosted panel's build, in version.json and the bundle)", () => {
  it("is the commit's first 12 characters and the UTC build time", () => {
    expect(panelBuildId("0d0a4e900bbd4f1e2a3b", new Date("2026-12-01T22:00:26.181Z"))).toBe("0d0a4e900bbd-20261201220026");
  });

  it("differs for the same commit built again", () => {
    const a = panelBuildId("abc", new Date("2026-12-01T22:00:26Z"));
    const b = panelBuildId("abc", new Date("2026-12-01T22:00:27Z"));
    expect(a).not.toBe(b);
  });

  it("says local when there's no commit", () => {
    expect(panelBuildId("", new Date("2026-12-01T00:00:00Z"))).toBe("local-20261201000000");
  });
});
