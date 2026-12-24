import { describe, expect, it } from "vitest";
import { needsAutoRefresh } from "../../../../../extension/panel/bom/load/autoRefresh";

const DAY = 24 * 60 * 60 * 1000;
const now = Date.parse("2026-12-24T12:00:00Z");

describe("opening an assembly from its saved copy", () => {
  it("refreshes it from Onshape when it wasn't published for 3 days, or never", () => {
    expect(needsAutoRefresh({ updatedAt: new Date(now - 3 * DAY - 1000).toISOString() }, now)).toBe(true);
    expect(needsAutoRefresh(null, now)).toBe(true);
    expect(needsAutoRefresh({}, now)).toBe(true);
  });
  it("goes by the publish time, not a later save on the website", () => {
    const old = new Date(now - 5 * DAY).toISOString();
    const recent = new Date(now - DAY).toISOString();
    expect(needsAutoRefresh({ publishedAt: old, updatedAt: recent }, now)).toBe(true);
    expect(needsAutoRefresh({ publishedAt: recent, updatedAt: old }, now)).toBe(false);
  });
  it("opens the saved copy as it is when published in the last 3 days", () => {
    expect(needsAutoRefresh({ updatedAt: new Date(now - 2 * DAY).toISOString() }, now)).toBe(false);
    expect(needsAutoRefresh({ updatedAt: new Date(now - 3 * DAY + 1000).toISOString() }, now)).toBe(false);
  });
});
