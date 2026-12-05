import { describe, expect, it } from "vitest";
import { buildTargetProblem, PRODUCTION_BACKEND_ORIGIN, PRODUCTION_PANEL_URL } from "../../../../extension/common/build/buildTargets";

describe("extension builds point only at production (L11)", () => {
  it("builds against the production server and panel", () => {
    expect(buildTargetProblem("production", `${PRODUCTION_BACKEND_ORIGIN}/`, PRODUCTION_PANEL_URL)).toBeNull();
    expect(buildTargetProblem("production", PRODUCTION_BACKEND_ORIGIN, PRODUCTION_PANEL_URL)).toBeNull();
  });

  it("refuses any other server, or a local panel", () => {
    expect(buildTargetProblem("production", "http://localhost:5050", PRODUCTION_PANEL_URL)).toMatch(/not the production server/);
    expect(buildTargetProblem("production", "https://demacia-bom-app-n2ag.onrender.com.evil.io", PRODUCTION_PANEL_URL)).toMatch(/not the production server/);
    expect(buildTargetProblem("production", "nonsense", PRODUCTION_PANEL_URL)).toMatch(/isn't a URL/);
    expect(buildTargetProblem("production", PRODUCTION_BACKEND_ORIGIN, "http://localhost:5173/panel/")).toMatch(/panel URL/);
    expect(buildTargetProblem("development", "http://localhost:5050", PRODUCTION_PANEL_URL)).not.toBeNull();
  });

  it("allows anything only in the explicit panel-dev mode", () => {
    expect(buildTargetProblem("panel-dev", "http://localhost:5050", "http://localhost:5173/panel/")).toBeNull();
  });
});
