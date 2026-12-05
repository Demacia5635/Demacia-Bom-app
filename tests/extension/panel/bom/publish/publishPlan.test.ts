import { describe, expect, it } from "vitest";
import { linkArrays } from "../../../../../extension/panel/bom/publish/publishPlan";
import { testRow } from "../rows/testRows";

describe("linkArrays", () => {
  it("links a part found by catalog number to its record, adding up copies of one record (2026-12-05)", () => {
    const links = linkArrays([
      testRow({ id: "k-new", recordId: "rec", quantity: 2 }),
      testRow({ id: "rec", quantity: 1 }),
      testRow({ id: "other", quantity: 3 }),
    ]);
    expect(links.parts).toEqual([
      { partID: "rec", quantity: 3 },
      { partID: "other", quantity: 3 },
    ]);
  });
});
