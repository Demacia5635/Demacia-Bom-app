import { describe, expect, it } from "vitest";
import { catalogProblemIds, studioAssemblyNumber, suggestStudioNumbers, suggestTreeNumbers } from "../../../../../extension/panel/bom/numnum/numberSuggestions";
import { findWorkOrderProblems, TOP_ASSEMBLY_ID } from "../../../../../extension/panel/bom/problems/workOrderProblems";
import { planNumNum } from "../../../../../extension/panel/bom/numnum/numNumPlan";
import { testRow } from "../rows/testRows";

// AutoCATNUM (DEMO)'s suggestion in a catalog-number problem box (the user's request, 2026-12-22).
const ids = (...list: string[]) => new Set(list);

describe("on a Part Studio's cards", () => {
  it("two cards on the same number both get one, never the same, never one on the page", () => {
    const rows = [
      testRow({ id: "long", name: "Bar 700", catalogNumber: "2603-1102" }),
      testRow({ id: "short", name: "Bar 172.7", catalogNumber: "2603-1102" }),
      testRow({ id: "other", name: "Plate", catalogNumber: "2603-1101" }),
    ];
    const out = suggestStudioNumbers(rows, ids("long", "short"), null);
    expect([...out]).toEqual([
      ["long", "2603-1103"],
      ["short", "2603-1104"],
    ]);
  });

  it("missing and wrong numbers: in the assembly the studio's numbers name", () => {
    const rows = [
      testRow({ id: "a", catalogNumber: "" }),
      testRow({ id: "b", catalogNumber: "2603-1101" }),
      testRow({ id: "c", catalogNumber: "26031102" }),
    ];
    expect([...suggestStudioNumbers(rows, ids("a", "c"), null)]).toEqual([
      ["a", "2603-1102"],
      ["c", "2603-1103"],
    ]);
  });

  it("nothing numbered: from the one assembly a part is used in; else none", () => {
    const rows = [testRow({ id: "a" }), testRow({ id: "b" }), testRow({ id: "c" })];
    const homes: Record<string, { catalogNumber: string }[]> = {
      a: [{ catalogNumber: "2714-3100" }],
      b: [{ catalogNumber: "2714-3100" }],
      c: [{ catalogNumber: "2714-3100" }, { catalogNumber: "2714-3200" }],
    };
    const out = suggestStudioNumbers(rows, ids("a", "b", "c"), (r) => homes[r.id]);
    expect([...out]).toEqual([
      ["a", "2714-3101"],
      ["b", "2714-3102"],
    ]);
    expect(suggestStudioNumbers(rows, ids("a"), (r) => (r.id === "a" ? [] : undefined)).size).toBe(0);
    expect(suggestStudioNumbers(rows, ids("a"), null).size).toBe(0);
  });

  it("locked and bought cards get none", () => {
    const rows = [testRow({ id: "s", partType: "purchased" }), testRow({ id: "n", catalogNumber: "2603-1101" })];
    expect(suggestStudioNumbers(rows, ids("s"), null).size).toBe(0);
  });
});

describe("in an assembly's tree (the BOM table)", () => {
  const rows = () => [
    testRow({ id: "arm", name: "Arm", isAssembly: true, catalogNumber: "2714-3100" }),
    testRow({ id: "p1", name: "Plate", parentId: "arm", catalogNumber: "2714-3101" }),
    testRow({ id: "p2", name: "Pin", parentId: "arm", catalogNumber: "2714-3101" }),
    testRow({ id: "p3", name: "Gear", parentId: "arm", catalogNumber: "2714-5001" }),
    testRow({ id: "p4", name: "Spacer", parentId: "arm", catalogNumber: "" }),
  ];

  it("each problem row gets the lowest free number in its assembly, all different", () => {
    const out = suggestTreeNumbers(rows(), { name: "Top", number: "2714-3000" }, ids("p1", "p2", "p3", "p4"));
    expect([...out]).toEqual([
      ["p1", "2714-3102"],
      ["p2", "2714-3103"],
      ["p3", "2714-3104"],
      ["p4", "2714-3105"],
    ]);
  });

  it("problem IDs come from the problems map's catalog-number entries (not the top's)", () => {
    const problems = new Map([
      ["p1", new Map([["catalogNumber", "x"]])],
      ["p4", new Map([["material", "x"]])],
      [TOP_ASSEMBLY_ID, new Map([["catalogNumber", "x"]])],
    ]);
    expect([...catalogProblemIds(problems)]).toEqual(["p1"]);
  });

  it("no project anywhere: none", () => {
    const blank = rows().map((r) => ({ ...r, catalogNumber: "" }));
    expect(suggestTreeNumbers(blank, { name: "Top", number: "" }, ids("p1")).size).toBe(0);
  });
});

describe("every kind of catalog-number problem gets one where a number can be worked out", () => {
  const top = { name: "Top", number: "2603-1000" };
  const tree = (n: string, extra: Partial<Parameters<typeof testRow>[0]> = {}) => [
    testRow({ id: "asm", name: "Arm", isAssembly: true, catalogNumber: "2603-1100" }),
    testRow({ id: "ok", name: "Plate", parentId: "asm", catalogNumber: "2603-1101" }),
    testRow({ id: "x", name: "Bar", parentId: "asm", catalogNumber: n, ...extra }),
  ];
  it.each([
    ["a part ending in 0", "2603-1110", "2603-1102"],
    ["not under its assembly", "2603-2201", "2603-1102"],
    // Both twins get one (the user's choice): Plate 2603-1102, Bar 2603-1103.
    ["a duplicate", "2603-1101", "2603-1103"],
    ["missing", "", "2603-1102"],
    ["not a catalog number", "2603 11O2", "2603-1102"],
    ["another project (a later year's)", "2711-1102", "2603-1102"],
  ])("%s", (_kind, number, expected) => {
    // The table's own checks flag it (the same map the cells show), and it gets a number.
    const rows = tree(number);
    const problems = catalogProblemIds(findWorkOrderProblems(rows, top, "Dana"));
    expect(problems.has("x")).toBe(true);
    expect(suggestTreeNumbers(rows, top, problems).get("x")).toBe(expected);
  });

  it("an earlier year's number is no problem (reused as it is): none", () => {
    const rows = tree("2511-1102");
    expect(catalogProblemIds(findWorkOrderProblems(rows, top, "Dana")).has("x")).toBe(false);
  });

  it("on a card too (a part ending in 0)", () => {
    const rows = [testRow({ id: "ok", catalogNumber: "2603-1101" }), testRow({ id: "x", catalogNumber: "2603-1110" })];
    expect(suggestStudioNumbers(rows, ids("x"), null).get("x")).toBe("2603-1102");
  });

  it("a sub-assembly that doesn't fit gets an assembly number, and its parts follow", () => {
    const rows = [
      testRow({ id: "asm", name: "Arm", isAssembly: true, catalogNumber: "2603-1105" }),
      testRow({ id: "p", name: "Plate", parentId: "asm", catalogNumber: "" }),
    ];
    const out = suggestTreeNumbers(rows, top, ids("asm", "p"));
    expect(out.get("asm")).toBe("2603-1100");
    expect(out.get("p")).toBe("2603-1101");
  });
});

describe("a project-wide part (AABB-0001…0009) fits in any assembly (the user's rule, 2026-12-22)", () => {
  const top = { name: "Top", number: "2603-1000" };
  const rows = [
    testRow({ id: "asm", name: "Arm", isAssembly: true, catalogNumber: "2603-1100" }),
    testRow({ id: "w", name: "Washer", parentId: "asm", catalogNumber: "2603-0002" }),
    testRow({ id: "p", name: "Plate", parentId: "asm", catalogNumber: "" }),
  ];

  it("no problem, so no suggestion; AutoCATNUM doesn't call it a conflict, and doesn't hand its number out", () => {
    const problems = catalogProblemIds(findWorkOrderProblems(rows, top, "Dana"));
    expect(problems.has("w")).toBe(false);
    expect(suggestTreeNumbers(rows, top, problems).has("w")).toBe(false);
    const plan = planNumNum(rows, top);
    expect(plan.result.conflicts.filter((c) => c.id === "w")).toEqual([]);
    expect(plan.proposals.map((x) => [x.id, x.number])).toEqual([["p", "2603-1101"]]);
  });
});

describe("AutoCATNUM on a Part Studio (the dialog's plan)", () => {
  it("in the assembly its numbered parts are in", () => {
    const rows = [testRow({ id: "a", catalogNumber: "2603-1101" }), testRow({ id: "b" }), testRow({ id: "s", partType: "purchased" }), testRow({ id: "c" })];
    const plan = planNumNum(rows, { name: "Studio", number: studioAssemblyNumber(rows.filter((r) => r.id !== "s")) ?? "" });
    expect(plan.proposals.map((p) => [p.id, p.number])).toEqual([
      ["b", "2603-1102"],
      ["c", "2603-1103"],
    ]);
  });

  it("nothing numbered: from the start typed (AABB-C: the parts get AABB-C001…)", () => {
    const rows = [testRow({ id: "a" }), testRow({ id: "b" })];
    expect(planNumNum(rows, { name: "Studio", number: "" }).result.project).toBeNull();
    const plan = planNumNum(rows, { name: "Studio", number: "" }, "2714-3");
    expect(plan.proposals.map((p) => [p.id, p.number])).toEqual([
      ["a", "2714-3001"],
      ["b", "2714-3002"],
    ]);
  });
});
