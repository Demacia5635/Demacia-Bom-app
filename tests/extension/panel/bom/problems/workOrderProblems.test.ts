import { afterEach, describe, expect, it } from "vitest";
import { findWorkOrderProblems, TOP_ASSEMBLY_ID } from "../../../../../extension/panel/bom/problems/workOrderProblems";
import { testRow } from "../rows/testRows";
import { setLanguage } from "../../../../../extension/panel/i18n/language";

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

describe("one catalog number on different items: the user's wording (2026-12-08)", () => {
  afterEach(() => setLanguage("en"));
  const rows = () => [made("a", "2710-4201", { name: "Plate" }), made("b", "2710-4201", { name: "Bracket" }), made("c", "2710-4201", { name: "Arm", isAssembly: true })];
  const text = () => findWorkOrderProblems(rows(), { name: "Top", number: "2710-4200" }, "").get("a")?.get("catalogNumber");

  it("names each other item as a part or an assembly", () => {
    expect(text()).toMatch(/^The catalog number 2710-4201 is also used by the part "Bracket" and the assembly "Arm"\. Give each its own catalog number in Onshape/);
  });

  it("in Hebrew", () => {
    setLanguage("he");
    expect(text()?.replace(/[⁨⁩]/g, "")).toMatch(/^המק״ט 2710-4201 משמש גם את החלק "Bracket" ואת ההרכבה "Arm"\. /);
  });
});

describe("an unanswered mirrored copy is a problem (the user's decision, 2026-12-13)", () => {
  afterEach(() => setLanguage("en"));
  const check = () =>
    findWorkOrderProblems([made("m", "2710-4201", { name: "Hex collar-Mirrored" }), made("ok", "2710-4202")], { name: "Top", number: "2710-4200" }, "", undefined, new Set(["m"]));

  it("flags the copy's name until it is answered, and nothing else", () => {
    const problems = check();
    expect(problems.get("m")?.get("name")).toBe("Mirrored copy: answer the question above");
    expect(problems.get("ok")).toBeUndefined();
    expect(problems.get(TOP_ASSEMBLY_ID)).toBeUndefined();
  });

  it("in Hebrew", () => {
    setLanguage("he");
    expect(check().get("m")?.get("name")).toBe("עותק משוקף: ענו על השאלה למעלה");
  });

  it("an answered copy (not pending) is no problem", () => {
    expect(findWorkOrderProblems([made("m", "2710-4201")], { name: "Top", number: "2710-4200" }, "").get("m")).toBeUndefined();
  });
});
