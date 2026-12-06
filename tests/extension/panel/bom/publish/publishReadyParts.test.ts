import { describe, expect, it } from "vitest";
import type { PartModel } from "../../../../../shared/util/misc/models";
import { readyParts, withPublished } from "../../../../../extension/panel/bom/publish/publishReadyParts";
import { findSameNumberGroups } from "../../../../../extension/panel/bom/rows/sameParts";
import { testRow } from "../rows/testRows";

const run = (rows: ReturnType<typeof testRow>[], opts: { problems?: string[]; db?: Partial<PartModel>[] } = {}) => {
  const { ready, held } = readyParts(rows, {
    groups: findSameNumberGroups(rows),
    savedRecords: { parts: (opts.db ?? []) as PartModel[], boms: [] },
    rootBomDB: null,
    problems: new Map((opts.problems ?? []).map((id) => [id, new Map()])),
    shapes: null,
  });
  return { ready: ready.map((r) => r.id), held: held.map((r) => r.id) };
};

describe("Publish ready parts (assembly dialog)", () => {
  it("takes new and edited parts with nothing to check, each once; skips saved unchanged parts, assemblies and Standard Content", () => {
    const rows = [
      testRow({ id: "asm", isAssembly: true, name: "Pod", catalogNumber: "2610-1100" }),
      testRow({ id: "new", parentId: "asm", name: "Fork", catalogNumber: "2610-1101" }),
      testRow({ id: "edited", parentId: "asm", source: "db", name: "Axle", catalogNumber: "2610-1102", modified: ["description"] }),
      testRow({ id: "edited", parentId: null, source: "db", name: "Axle", catalogNumber: "2610-1102", modified: ["description"] }),
      testRow({ id: "same", parentId: "asm", source: "db", name: "Hub", catalogNumber: "2610-1103" }),
      testRow({ id: "screw", parentId: "asm", isStandardContent: true, name: "Screw", catalogNumber: "" }),
    ];
    expect(run(rows)).toEqual({ ready: ["new", "edited"], held: [] });
  });

  it("holds back parts with no number, a problem, a number shared in the tree, or one used outside it", () => {
    const rows = [
      testRow({ id: "ok", name: "Fork", catalogNumber: "2610-1101" }),
      testRow({ id: "nonum", name: "Bracket", catalogNumber: "" }),
      testRow({ id: "prob", name: "Clip", catalogNumber: "2610-1102" }),
      testRow({ id: "twinA", name: "Left", catalogNumber: "2610-1103" }),
      testRow({ id: "twinB", name: "Right", catalogNumber: "2610-1103" }),
      testRow({ id: "outside", name: "Spacer", catalogNumber: "2610-1104" }),
    ];
    const db = [{ id: "elsewhere", name: "Old spacer", catalogNumber: "2610-1104" }];
    expect(run(rows, { problems: ["prob"], db })).toEqual({ ready: ["ok"], held: ["nonum", "prob", "twinA", "twinB", "outside"] });
  });

  it("a published part's other uses get its saved state but keep their own place in the tree", () => {
    const before = testRow({ id: "p", parentId: "a", quantity: 2, source: "onshape-only", revision: "", modified: ["name"], name: "Fork" });
    const after = { ...before, source: "db" as const, revision: "1", modified: [], dbUpdatedAt: "t1" };
    const otherUse = { ...before, parentId: "b", quantity: 5, isExpanded: true };
    const next = withPublished(otherUse, before, after);
    expect(next).toMatchObject({ parentId: "b", quantity: 5, isExpanded: true, source: "db", revision: "1", modified: [], dbUpdatedAt: "t1" });
  });
});
