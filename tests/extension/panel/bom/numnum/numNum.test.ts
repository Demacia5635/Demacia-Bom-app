import { describe, expect, it } from "vitest";
import type { CatalogNode } from "../../../../../shared/util/parts/catalogNumbers";
import { numNum, validateManualNumber } from "../../../../../extension/panel/bom/numnum/numNum";

const part = (id: string, number = "", more: Partial<CatalogNode> = {}): CatalogNode => ({ id, name: id, number, isAssembly: false, exempt: false, children: [], ...more });
const asm = (id: string, number: string, children: CatalogNode[], more: Partial<CatalogNode> = {}): CatalogNode => ({
  id,
  name: id,
  number,
  isAssembly: true,
  exempt: false,
  children,
  ...more,
});

describe("NumNum (parked first draft, 2026-12-14)", () => {
  it("lines up with a number already there: ass1 → ass2 → part 2714-2103", () => {
    const tree = asm("ass1", "", [asm("ass2", "", [part("p", "2714-2103"), part("q")])]);
    const r = numNum(tree);
    expect(r.project).toBe("2714");
    expect(r.assignments.get("ass2")).toBe("2714-2100");
    expect(r.assignments.get("ass1")).toBe("2714-2000");
    expect(r.assignments.get("q")).toBe("2714-2101");
    expect(r.conflicts).toEqual([]);
    expect(r.remainingProblems).toEqual([]);
  });

  it("numbers an empty tree from the start typed (AABB-C), assemblies before parts, bought items skipped", () => {
    const tree = asm("top", "", [part("a"), asm("sub", "", [part("b")]), part("screw", "", { exempt: true })]);
    const r = numNum(tree, { start: "2714-3" });
    expect(Object.fromEntries(r.assignments)).toEqual({
      top: "2714-3000",
      sub: "2714-3100",
      a: "2714-3001",
      b: "2714-3101",
    });
    expect(r.remainingProblems).toEqual([]);
  });

  it("no project anywhere: a conflict, nothing numbered", () => {
    const r = numNum(asm("top", "", [part("a")]));
    expect(r.conflicts.map((c) => c.code)).toEqual(["noProject"]);
    expect(r.assignments.size).toBe(0);
    // Not "AABB-C": the same.
    expect(numNum(asm("top", "", [part("a")]), { start: "2714" }).conflicts.map((c) => c.code)).toEqual(["noProject"]);
  });

  it("too deep: an assembly below CDE0 is a warning, with its path", () => {
    const tree = asm("top", "2714-1000", [asm("l2", "", [asm("l3", "", [asm("l4", "", [part("x")])])])]);
    const r = numNum(tree);
    expect(r.assignments.get("l2")).toBe("2714-1100");
    expect(r.assignments.get("l3")).toBe("2714-1110");
    expect(r.nestingWarnings).toEqual([{ id: "l4", code: "tooDeep", path: ["top", "l2", "l3", "l4"], parent: "2714-1110" }]);
  });

  it("a number that can't work is a conflict, with a suggestion", () => {
    const tree = asm("top", "2714-1000", [asm("sub", "2714-1100", []), part("p", "2714-2001")]);
    const r = numNum(tree);
    expect(r.conflicts).toEqual([{ id: "p", name: "p", number: "2714-2001", code: "doesNotFit", vars: { number: "2714-2001", parent: "2714-1000" }, suggested: "2714-1001" }]);
  });

  it("the typed number is checked against every rule", () => {
    const tree = asm("top", "2714-1000", [asm("sub", "2714-1100", []), part("p", "2714-2001")]);
    expect(validateManualNumber(tree, "p", "12-34")).toEqual({ ok: false, code: "format" });
    expect(validateManualNumber(tree, "p", "2714-1101")).toMatchObject({ ok: false, code: "rules" });
    expect(validateManualNumber(tree, "p", "2714-1100")).toMatchObject({ ok: false, code: "rules" });
    expect(validateManualNumber(tree, "p", " 2714-1001 ")).toEqual({ ok: true, number: "2714-1001" });
  });
});
