import { describe, expect, it } from "vitest";
import manifest from "../../../../extension/common/manifest.json";
import {
  FIREFOX_PANEL_PATH,
  firefoxCsp,
  firefoxShownVersion,
  toFirefoxManifest,
} from "../../../../extension/common/build/firefoxManifest";
import { PRODUCTION_PANEL_URL } from "../../../../extension/common/build/buildTargets";
import pkg from "../../../../package.json";

describe("Firefox 6.1.0 F: the same shell as Chrome", () => {
  const firefox = toFirefoxManifest({ ...manifest, version: pkg.version }, { version: pkg.firefoxVersion, panelUrl: PRODUCTION_PANEL_URL }) as Record<
    string,
    unknown
  > & { sidebar_action: { default_panel: string }; content_security_policy: { extension_pages: string } };

  it("its own version, numbers only (Firefox and AMO refuse anything else); Chrome's stays", () => {
    expect(firefox.version).toBe(pkg.firefoxVersion);
    expect(pkg.firefoxVersion).toMatch(/^\d+\.\d+\.\d+$/);
    expect(pkg.version).toBe("6.0.0");
  });

  it("shown as \"6.1.0 F\"", () => {
    expect(firefoxShownVersion("6.1.0")).toBe("6.1.0 F");
  });

  it("the sidebar is the shell page Chrome's side panel shows", () => {
    expect(firefox.sidebar_action.default_panel).toBe(FIREFOX_PANEL_PATH);
    expect(manifest.side_panel.default_path).toBe(FIREFOX_PANEL_PATH);
  });

  it("CSP: scripts from the extension only, no plugins, frames only from the hosted panel's exact folder", () => {
    expect(firefox.content_security_policy.extension_pages).toBe(
      "script-src 'self'; object-src 'none'; frame-src https://demacia5635.github.io/Demacia-Bom-app/panel/"
    );
    expect(firefoxCsp(PRODUCTION_PANEL_URL)).not.toMatch(/frame-src https:\/\/demacia5635\.github\.io(;|$)/);
  });

  it("refuses a panel URL that isn't a folder", () => {
    expect(() => firefoxCsp("https://demacia5635.github.io/Demacia-Bom-app/panel/index.html")).toThrow();
    expect(() => firefoxCsp("https://demacia5635.github.io/Demacia-Bom-app/panel/?x=1")).toThrow();
  });

  it("no Chrome-only keys", () => {
    for (const key of ["key", "minimum_chrome_version", "side_panel"]) expect(firefox).not.toHaveProperty(key);
  });
});
