import { describe, expect, it } from "vitest";
import { workOrderColumns } from "../../../../../web/pages/workOrder/table/WorkOrderColumns";
import { strings } from "../../../../../web/pages/workOrder/workOrder.strings";

describe("the work order's Designer column", () => {
  const columns = workOrderColumns();
  const keys = columns.map((c) => c.key);

  it("comes right after Name (the two frozen columns stay Avatar and Name)", () => {
    expect(keys.slice(0, 3)).toEqual(["avatar", "name", "designer"]);
  });

  it("is shown only, never edited here", () => {
    const designer = columns.find((c) => c.key === "designer");
    expect(designer?.isDisabled?.({} as never)).toBe(true);
  });

  it("is labelled in both languages", () => {
    expect(strings.en.colDesigner).toBe("Designer");
    expect(strings.he.colDesigner).toBe("מתכנן");
  });
});
