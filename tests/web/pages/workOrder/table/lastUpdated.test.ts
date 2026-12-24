import { describe, expect, it } from "vitest";
import { formatIsraelTime, lastUpdatedOf } from "../../../../../web/pages/workOrder/table/useWorkOrderRows";

describe("a work order's Last updated: the part's revision date", () => {
  it("is when the part's revision last changed, in Israel time", () => {
    const revisionAt = "2026-12-20T08:30:00.000Z";
    expect(lastUpdatedOf({ partType: "regular", revisionAt })).toBe(formatIsraelTime(revisionAt));
    expect(lastUpdatedOf({ partType: "regular", revisionAt })).toBe("26/12/20-10:30:00");
  });

  it("is blank when the date isn't known (not backfilled yet, or no part record)", () => {
    expect(lastUpdatedOf({ partType: "regular" })).toBe("");
    expect(lastUpdatedOf(undefined)).toBe("");
  });

  it("is — for bought items, which have no revision", () => {
    expect(lastUpdatedOf({ partType: "purchased", revisionAt: "2026-12-20T08:30:00.000Z" })).toBe("—");
    expect(lastUpdatedOf({ partType: "standard" })).toBe("—");
    expect(lastUpdatedOf({ isStandardContent: true })).toBe("—");
  });
});
