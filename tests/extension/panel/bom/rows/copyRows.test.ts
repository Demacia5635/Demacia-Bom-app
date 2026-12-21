import { describe, expect, it } from "vitest";
import type AssemblyBomRow from "../../../../../extension/panel/bom/models/assemblyBomRow";
import { combineSameNumber, membersOf, pickRecordRow } from "../../../../../extension/panel/bom/rows/copyRows";
import { testRow } from "./testRows";

const keep = (r: AssemblyBomRow) => r;

describe("pickRecordRow", () => {
  it("prefers a copy saved in the database, then the first in tree order", () => {
    const a = testRow({ id: "b-2", source: "onshape-only" });
    const b = testRow({ id: "b-9", source: "db" });
    const c = testRow({ id: "a-1", source: "onshape-only" });
    expect(pickRecordRow([a, b, c]).id).toBe("b-9");
    expect(pickRecordRow([a, c]).id).toBe("b-2");
  });

  it("keeps the copy the record is saved under, so its Onshape key doesn't flip (2026-12-05)", () => {
    // Two Onshape parts with the same number, one record (found by number), saved under "k-2".
    const first = testRow({ id: "k-1", source: "db", recordId: "rec", recordKey: "k-2" });
    const second = testRow({ id: "k-2", source: "db", recordId: "rec", recordKey: "k-2" });
    expect(pickRecordRow([first, second]).id).toBe("k-2");
    expect(pickRecordRow([second, first]).id).toBe("k-2");
    // That copy gone from the tree: the first in tree order.
    const third = testRow({ id: "k-3", source: "db", recordId: "rec", recordKey: "k-2" });
    expect(pickRecordRow([third, first]).id).toBe("k-3");
  });

  it("the combined part saves to the one record, under the kept copy's key", () => {
    const one = testRow({ id: "k-1", parentId: null, catalogNumber: "2714-3007", name: "Pulley", source: "db", recordId: "rec", recordKey: "k-2" });
    const two = testRow({ id: "k-2", parentId: null, catalogNumber: "2714-3007", name: "2714-3007", source: "db", recordKey: "k-2" });
    const [combined] = combineSameNumber([one, two], new Set(["2714-3007"]), keep);
    expect(combined.id).toBe("k-2");
    expect(combined.recordId ?? combined.id).toBe("k-2");
    expect(membersOf(combined).map((m) => m.id)).toEqual(["k-1", "k-2"]);
  });
});

describe("combineSameNumber", () => {
  const spacer = (id: string, parentId: string | null, quantity: number, fields: Partial<AssemblyBomRow> = {}) =>
    testRow({ id, parentId, quantity, catalogNumber: "2714-1003", name: "Spacer", ...fields });

  it("makes one row per parent with the quantities added, using one record", () => {
    const rows = [spacer("s1", "p1", 2), spacer("s2", "p1", 3), spacer("s3", "p2", 1)];
    const out = combineSameNumber(rows, new Set(["2714-1003"]), keep);
    expect(out).toHaveLength(2);
    const [inP1, inP2] = out;
    expect(inP1).toMatchObject({ id: "s1", parentId: "p1", quantity: 5 });
    expect(membersOf(inP1).map((m) => m.id)).toEqual(["s1", "s2"]);
    // Under p2 the only copy isn't the record's: it keeps it as its copy, for Publish.
    expect(inP2).toMatchObject({ id: "s1", parentId: "p2", quantity: 1 });
    expect(membersOf(inP2).map((m) => m.id)).toEqual(["s3"]);
  });

  it("keeps edits made before combining, the first row's winning", () => {
    const rows = [
      spacer("s1", "p1", 1, { material: "PLA", modified: ["material"] }),
      spacer("s2", "p1", 1, { material: "ABS", engineer: "Dana", modified: ["material", "engineer"] }),
    ];
    const [one] = combineSameNumber(rows, new Set(["2714-1003"]), keep);
    expect(one).toMatchObject({ material: "PLA", engineer: "Dana" });
  });

  it("leaves other numbers, assemblies and bought parts alone", () => {
    const rows = [
      spacer("s1", "p1", 1),
      spacer("s2", "p1", 1),
      testRow({ id: "x", catalogNumber: "2714-2000" }),
      testRow({ id: "asm", catalogNumber: "2714-1003", name: "Spacer", isAssembly: true }),
      testRow({ id: "bought", catalogNumber: "2714-1003", name: "Spacer", vendor: "McMaster", partType: "purchased" }),
    ];
    const out = combineSameNumber(rows, new Set(["2714-1003"]), keep);
    expect(out.map((r) => r.id)).toEqual(["s1", "x", "asm", "bought"]);
  });

  it("passes each combined row through retrack (its list of edits)", () => {
    const seen: string[] = [];
    combineSameNumber([spacer("s1", "p1", 1), spacer("s2", "p1", 1)], new Set(["2714-1003"]), (r) => {
      seen.push(r.id);
      return r;
    });
    expect(seen).toEqual(["s1"]);
  });
});
