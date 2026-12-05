import { describe, expect, it } from "vitest";
import { summaryLine } from "../../../../src/website/pages/workOrders/workOrderSummary";

describe("summaryLine", () => {
  it("lists made parts by status, then the bought ones", () => {
    expect(
      summaryLine({
        byStatus: { "Finished Manufacturing": 24, "In manufacturing": 2, Untracked: 3 },
        purchased: { lines: 23, toBuy: 1, finished: 19, untracked: 3 },
      })
    ).toBe("2 in manufacturing · 24 finished manufacturing · 1 to buy · 19 bought");
  });

  it("leaves out what's zero, and untracked bought parts", () => {
    expect(summaryLine({ byStatus: { "In Planning": 4 }, purchased: { lines: 2, toBuy: 0, finished: 0, untracked: 2 } })).toBe("4 in planning");
    expect(summaryLine({ purchased: { lines: 5, toBuy: 5, finished: 0, untracked: 0 } })).toBe("5 to buy");
    expect(summaryLine({})).toBe("");
  });
});
