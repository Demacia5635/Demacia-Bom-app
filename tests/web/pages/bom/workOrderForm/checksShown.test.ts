import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * The work-order form's checks (catalog numbers, unpublished part, material, engineer, BOM id)
 * throw CheckFailed, so the user sees which part to fix. A plain Error's
 * message is hidden as a bug's ("Something went wrong"): the live bug of
 * website 4.1.0.
 */
describe("WorkOrderForm: failed checks are shown", () => {
  it("throws no plain Error", () => {
    const src = readFileSync(resolve(__dirname, "../../../../../web/pages/bom/workOrderForm/WorkOrderForm.tsx"), "utf8");
    expect(src).not.toMatch(/throw new Error\(/);
    expect(src.match(/throw new CheckFailed\(/g)?.length).toBe(5);
  });
});
