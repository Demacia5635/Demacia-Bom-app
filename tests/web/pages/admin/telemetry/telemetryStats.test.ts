import { describe, expect, it } from "vitest";
import { statsFromEvents, MAX_STATS_DAYS, statsRange } from "../../../../../web/pages/admin/telemetry/telemetryStats";

describe("statsFromEvents", () => {
  it("totals per Israel-time day and per user, users with most requests first", () => {
    const stats = statsFromEvents([
      // 23:30 UTC on the 1st is already the 2nd in Israel
      { at: "2026-11-01T23:30:00Z", user: "Dana", counts: { bom: 3, render: 2 }, failed: 1, ok: false },
      { at: "2026-11-02T08:00:00Z", user: "Dana", counts: { bom: 1 }, failed: 0, ok: true },
      { at: "2026-11-03T08:00:00Z", user: "", counts: { stl: 10 }, failed: 0, ok: true },
    ]);
    expect(stats.days).toEqual([
      { day: "2026-11-02", events: 2, requests: 6, failed: 1, failedEvents: 1, byKind: { bom: 4, render: 2 } },
      { day: "2026-11-03", events: 1, requests: 10, failed: 0, failedEvents: 0, byKind: { stl: 10 } },
    ]);
    expect(stats.users.map((u) => [u.user, u.requests])).toEqual([["", 10], ["Dana", 6]]);
  });
});

describe("statsRange: what the server's /telemetry/stats accepts", () => {
  const now = Date.parse("2026-12-06T12:00:00Z");
  const span = (r: { from: string; to: string }) => Date.parse(r.to) - Date.parse(r.from);

  it("never asks for more than the server's 366 days (it refused 366 days and a minute: 400)", () => {
    expect(span(statsRange(null, now))).toBe(MAX_STATS_DAYS * 86_400_000);
    expect(span(statsRange(1000, now))).toBe(MAX_STATS_DAYS * 86_400_000);
  });

  it("covers the last N days, ending a minute ahead", () => {
    const r = statsRange(7, now);
    expect(r.to).toBe("2026-12-06T12:01:00.000Z");
    expect(span(r)).toBe(7 * 86_400_000);
  });
});
