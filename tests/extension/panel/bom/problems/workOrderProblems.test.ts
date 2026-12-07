import { describe, expect, it } from "vitest";
import { findWorkOrderProblems, TOP_ASSEMBLY_ID } from "../../../../../extension/panel/bom/problems/workOrderProblems";
import { testRow } from "../rows/testRows";

const made = (id: string, catalogNumber: string, more: Parameters<typeof testRow>[0] = {}) =>
  testRow({ id, name: id, catalogNumber, material: "Aluminum", engineer: "Dana", source: "db", ...more });

const topProblem = (number: string, rows = [made("p", number.replace(/0$/, "1"))]) =>
  findWorkOrderProblems(rows, { name: "Top", number }, "").get(TOP_ASSEMBLY_ID)?.get("catalogNumber");

describe("the panel's work-order checks: a work order from an assembly at any level (the user's decision, 2026-12-07)", () => {
  it("a top at any assembly level is fine, as on the website", () => {
    expect(topProblem("2710-0000")).toBeUndefined();
    expect(topProblem("2710-3000")).toBeUndefined();
    expect(topProblem("2710-4200")).toBeUndefined();
    expect(topProblem("2710-4210")).toBeUndefined();
  });

  it("a top whose number isn't an assembly number is still flagged", () => {
    expect(topProblem("2710-4201", [])).toBeTruthy();
    expect(topProblem("", [])).toBeTruthy();
  });

  it("the insides are still checked against the top's own level", () => {
    const problems = findWorkOrderProblems([made("ok", "2710-4201"), made("other", "2799-0001")], { name: "Top", number: "2710-4200" }, "");
    expect(problems.get(TOP_ASSEMBLY_ID)).toBeUndefined();
    expect(problems.get("ok")).toBeUndefined();
    expect(problems.get("other")?.get("catalogNumber")).toBeTruthy();
  });
});
