import { describe, expect, it } from "vitest";
import { planNumNum, seasonYear, startExample, withCatalogNumbers } from "../../../../../extension/panel/bom/numnum/numNumPlan";
import { validateManualNumber } from "../../../../../extension/panel/bom/numnum/numNum";
import { testRow } from "../rows/testRows";

const rows = () => [
  testRow({ id: "arm", name: "Arm", isAssembly: true, catalogNumber: "" }),
  testRow({ id: "plate", name: "Plate", parentId: "arm", catalogNumber: "2714-3103" }),
  testRow({ id: "pin", name: "Pin", parentId: "arm", catalogNumber: "" }),
  testRow({ id: "bracket", name: "Bracket", catalogNumber: "" }),
  testRow({ id: "screw", name: "Screw", catalogNumber: "", isStandardContent: true }),
];

describe("NumNum in the panel (admin only)", () => {
  it("proposes numbers in Onshape's order from the panel's rows, lined up with the ones there", () => {
    const plan = planNumNum(rows(), { name: "Top", number: "2714-3000" });
    expect(plan.proposals.map((p) => [p.name, p.number])).toEqual([
      ["Arm", "2714-3100"],
      ["Pin", "2714-3101"],
      ["Bracket", "2714-3001"],
    ]);
    expect(plan.topNumber).toBeUndefined();
    expect(plan.result.conflicts).toEqual([]);
  });

  it("a top without a number: from the start typed (AABB-C), shown as a step in Onshape", () => {
    const empty = rows().map((r) => ({ ...r, catalogNumber: "" }));
    expect(planNumNum(empty, { name: "Top", number: "" }).result.project).toBeNull();
    const plan = planNumNum(empty, { name: "Top", number: "" }, "2714-3");
    expect(plan.topNumber).toBe("2714-3000");
    expect(plan.proposals.map((p) => p.number)).toEqual(["2714-3100", "2714-3101", "2714-3102", "2714-3001"]);
  });

  it("Apply: every use of an item gets its number; the top (no row) is left out", () => {
    const before = [...rows(), testRow({ id: "pin", name: "Pin", parentId: "bracket-asm", catalogNumber: "" })];
    const after = withCatalogNumbers(before, new Map([["pin", "2714-3101"], ["__top__", "2714-3000"]]));
    expect(after.filter((r) => r.id === "pin").map((r) => r.catalogNumber)).toEqual(["2714-3101", "2714-3101"]);
    expect(after.find((r) => r.id === "plate")).toBe(before.find((r) => r.id === "plate"));
    expect(withCatalogNumbers(before, new Map([["__top__", "2714-3000"]]))).toBe(before);
  });

  it("a number typed in the dialog is checked on the panel's tree", () => {
    const plan = planNumNum(rows(), { name: "Top", number: "2714-3000" });
    expect(validateManualNumber(plan.root, "bracket", "2714-3002", plan.result.assignments)).toEqual({ ok: true, number: "2714-3002" });
    expect(validateManualNumber(plan.root, "bracket", "2714-3101", plan.result.assignments)).toMatchObject({ ok: false, code: "rules" });
  });

  it("the season's year: September to December count as the next year", () => {
    expect(seasonYear(new Date(2026, 11, 14))).toBe("27");
    expect(seasonYear(new Date(2027, 2, 1))).toBe("27");
    expect(seasonYear(new Date(2027, 8, 1))).toBe("28");
    expect(startExample(new Date(2026, 11, 14))).toBe("2714-3");
  });
});
