import { describe, expect, it } from "vitest";
import { progressOfLines, progressOfSummary } from "../../../../src/website/util/workOrders/workOrderProgress";
import { boughtStatus } from "../../../../src/website/pages/workOrder/table/workOrderOptions";

describe("progressOfLines", () => {
  it("counts made and bought lines, leaving Untracked out", () => {
    const p = progressOfLines([
      { statusCode: "Finished Manufacturing", Priority: "Finished" },
      { statusCode: "In manufacturing", Priority: "High" },
      { statusCode: "Finished", Priority: "Finished" }, // bought, finished
      { statusCode: "To buy", Priority: "Medium" }, // bought, not yet
      { statusCode: "Untracked", Priority: "Medium" }, // not followed
    ]);
    expect(p).toEqual({ finished: 2, total: 4, percent: 50 });
  });

  it("is 100% with nothing to follow", () => {
    expect(progressOfLines([{ statusCode: "Untracked" }])).toEqual({ finished: 0, total: 0, percent: 100 });
  });
});

describe("progressOfSummary", () => {
  it("uses the server's progress when it sends one", () => {
    expect(progressOfSummary({ progress: { finished: 43, total: 46, percent: 93 }, madeParts: 26, finishedParts: 24 })).toEqual({ finished: 43, total: 46, percent: 93 });
  });

  it("works the same numbers out of the older fields", () => {
    expect(progressOfSummary({ madeParts: 26, finishedParts: 24, purchased: { lines: 22, toBuy: 3, finished: 19, untracked: 2 } })).toEqual({ finished: 43, total: 46, percent: 93 });
    expect(progressOfSummary({})).toEqual({ finished: 0, total: 0, percent: 100 });
  });
});

describe("a mixed order, as the page and the server both count it", () => {
  // The page shows a bought line's status through boughtStatus (useWorkOrderRows):
  // a bought line stored "Untracked" with priority "Finished" shows as "Finished".
  // The server's progress classifies bought lines the same way (serv 4265c87).
  const stored = [
    { bought: false, statusCode: "Finished Manufacturing", Priority: "Finished" }, // made, finished
    { bought: false, statusCode: "Untracked", Priority: "Medium" }, // made outside: not followed
    { bought: true, statusCode: "Untracked", Priority: "Finished" }, // bought, finished (by priority)
    { bought: true, statusCode: "In Planning", Priority: "High" }, // bought, still to buy
    { bought: true, statusCode: "Untracked", Priority: "Medium" }, // bought, not followed
  ];

  it("gives 2 finished of 3 on the page", () => {
    const rows = stored.map((l) => ({ ...l, statusCode: l.bought ? boughtStatus(l.statusCode, l.Priority) : l.statusCode }));
    expect(progressOfLines(rows)).toEqual({ finished: 2, total: 3, percent: 67 });
  });

  it("gives the same from the summary's counts (made + purchased)", () => {
    expect(progressOfSummary({ madeParts: 1, finishedParts: 1, purchased: { lines: 3, toBuy: 1, finished: 1, untracked: 1 } })).toEqual({ finished: 2, total: 3, percent: 67 });
  });
});
