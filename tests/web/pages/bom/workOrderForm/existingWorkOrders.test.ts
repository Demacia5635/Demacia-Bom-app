import { describe, expect, it } from "vitest";
import type { WorkOrderModel } from "../../../../../shared/util/misc/models";
import { existingOrderQuestion, liveOrdersOf } from "../../../../../web/pages/bom/workOrderForm/existingWorkOrders";

const wo = (id: string, over: Partial<WorkOrderModel> = {}): WorkOrderModel =>
  ({ id, name: id, bomID: "b1", createdAt: "2026-12-01T10:00:00Z", ...over }) as WorkOrderModel;

describe("liveOrdersOf", () => {
  it("keeps this BOM's live orders, newest first", () => {
    const list = [
      wo("old", { createdAt: "2026-11-01T10:00:00Z" }),
      wo("other", { bomID: "b2" }),
      wo("new", { createdAt: "2026-12-04T10:00:00Z" }),
      wo("hidden", { deletion: { state: "pending", requestedAt: "2026-12-04T10:00:00Z", requestedBy: "Noa" } }),
    ];
    expect(liveOrdersOf(list, "b1").map((o) => o.id)).toEqual(["new", "old"]);
    expect(liveOrdersOf(null, "b1")).toEqual([]);
  });
});

describe("existingOrderQuestion", () => {
  it("names the newest, and how many more", () => {
    expect(existingOrderQuestion([wo("Robot build")])).toBe("This assembly already has a work order, “Robot build”.");
    expect(existingOrderQuestion([wo("Robot build"), wo("a"), wo("b")])).toBe("This assembly already has a work order, “Robot build” (+2 more).");
    expect(existingOrderQuestion([wo("x", { name: "  " })])).toBe("This assembly already has a work order, “Work order (no number yet)”.");
  });
  it("calls a numbered work order by its number (#50)", () => {
    expect(existingOrderQuestion([wo("x", { name: "Old name", serialNumber: 1042 })])).toBe("This assembly already has a work order, “Work order 1042”.");
  });
});
