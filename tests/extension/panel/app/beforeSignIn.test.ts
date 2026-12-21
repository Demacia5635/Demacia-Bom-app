import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Sec (7.0.0): the shell tells the panel its tab's location before sign-in,
 * as 6.0.0 does, so the panel must send nothing about it (or anything else)
 * to our server or telemetry before sign-in. Everything that does sits inside
 * GoogleSignInGate; outside it only these run, and none of them sends data.
 * (Telemetry itself sends nothing without a session: telemetry.test.ts.)
 */
const APP = "extension/panel/app/PanelApp.tsx";
const app = readFileSync(APP, "utf8");

describe("before Google sign-in, nothing about the tab leaves the panel", () => {
  it("only the language switch, update bar, server banner and toasts render outside the sign-in gate", () => {
    const main = app.slice(app.indexOf("<main"), app.indexOf("</PanelThemeContext.Provider>"));
    const outside = main.slice(0, main.indexOf("<GoogleSignInGate>")) + main.slice(main.indexOf("</GoogleSignInGate>"));
    const tags = [...outside.matchAll(/<([A-Z]\w*)/g)].map((m) => m[1]);
    expect(tags.sort()).toEqual(["LanguageSwitch", "PanelErrorBoundary", "PanelServerBanner", "PanelUpdateBar", "Toasts"].sort());
  });

  it("those don't send location, telemetry or database requests", () => {
    for (const name of ["LanguageSwitch", "PanelUpdateBar", "PanelServerBanner", "PanelErrorBoundary", "Toasts"]) {
      const from = new RegExp(`import (?:${name}|\\{[^}]*\\b${name}\\b[^}]*\\}) from "([^"]+)"`).exec(app)?.[1];
      expect(from, name).toBeDefined();
      const base = resolve(dirname(APP), from!);
      const file = [".tsx", ".ts"].map((ext) => base + ext).find((f) => {
        try {
          readFileSync(f);
          return true;
        } catch {
          return false;
        }
      })!;
      const text = readFileSync(file, "utf8");
      expect(text, name).not.toMatch(/telemetry\/telemetry|fetchFromApi|bomApi|ApiService|useOnshapeLocation|onBridgeLocation/);
    }
  });

  it("the panel's own start-up calls outside the gate are the public server info, nothing about the tab", () => {
    const body = app.slice(app.indexOf("export default function"));
    const beforeReturn = body.slice(0, body.indexOf("return ("));
    expect([...beforeReturn.matchAll(/\b(load\w+|fetch\w*|send\w*|record\w+)\(/g)].map((m) => m[1])).toEqual(["loadAdminName"]);
  });
});
