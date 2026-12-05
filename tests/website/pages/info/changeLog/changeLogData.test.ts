import { describe, expect, it } from "vitest";
import { appendGroups, describeChange, formatValue, idsInChange, recordPath, type AuditEntry, type AuditGroup } from "../../../../../src/website/pages/info/changeLog/changeLogData";

const names = new Map([["p1", "Bracket"], ["p2", "Spacer"], ["b9", "Wheel pod"]]);

describe("describeChange", () => {
  it("shows a plain field as before → after", () => {
    expect(describeChange({ field: "material", before: "Aluminum", after: "Steel" })).toEqual({ label: "material", before: "Aluminum", after: "Steel" });
    expect(describeChange({ field: "catalogNumber", before: null, after: "5635-25-100" })).toEqual({ label: "catalog #", before: "—", after: "5635-25-100" });
  });

  it("names the part of a work-order line", () => {
    expect(describeChange({ field: "parts[p1].statusCode", before: "In Planning", after: "In manufacturing" }, names)).toEqual({
      label: "Bracket · status",
      before: "In Planning",
      after: "In manufacturing",
    });
  });

  it("shows a file re-export as one line", () => {
    expect(describeChange({ field: "files", after: "re-exported (stl, image)" })).toEqual({ label: "files", text: "re-exported (stl, image)" });
  });

  it("sums up a BOM list: added, removed, quantities", () => {
    const line = describeChange({ field: "parts", before: { removed: ["p2"] }, after: { added: ["p1", "p3"], quantity: ["p1: 2 → 3"] } }, names);
    expect(line).toEqual({ label: "parts", text: "+2 parts (Bracket, p3) · −1 part (Spacer) · qty Bracket 2 → 3" });
    expect(describeChange({ field: "subAssemblies", before: null, after: { added: ["b9"] } }, names).text).toBe("+1 sub-assembly (Wheel pod)");
  });
});

describe("idsInChange", () => {
  it("finds the part ids to look up", () => {
    expect(idsInChange({ field: "parts[p1].Priority" })).toEqual(["p1"]);
    expect(idsInChange({ field: "parts", before: { removed: ["p2"] }, after: { added: ["p3"], quantity: ["p4: 1 → 2"] } })).toEqual(["p2", "p3", "p4"]);
    expect(idsInChange({ field: "material" })).toEqual([]);
  });
});

describe("formatValue", () => {
  it("keeps values short", () => {
    expect(formatValue(undefined)).toBe("—");
    expect(formatValue(true)).toBe("true");
    expect(formatValue(["a", 2])).toBe("a, 2");
    expect(formatValue({ a: "x".repeat(200) }).endsWith("…")).toBe(true);
  });
});

describe("recordPath", () => {
  const e = (collection: string, recordId?: string) => ({ id: "1", at: "", action: "update", collection, recordId, changes: [] }) as AuditEntry;
  it("opens parts, BOMs and work orders; not Drive files or the system", () => {
    expect(recordPath(e("part", "p 1"))).toBe("/partSearch?part=p%201");
    expect(recordPath(e("bom", "b1"))).toBe("/bom/b1");
    expect(recordPath(e("workOrder", "w1"))).toBe("/workOrder/w1");
    expect(recordPath(e("driveFile", "f1"))).toBeNull();
    expect(recordPath(e("part"))).toBeNull();
  });
});

describe("appendGroups", () => {
  const entry = (id: string): AuditEntry => ({ id, at: "", action: "update", collection: "part", changes: [] });
  const pub = (who: string, from: string, ids: string[]): AuditGroup => ({ kind: "publish", who, from, to: "t", count: ids.length, entries: ids.map(entry) });

  it("joins a publish group cut by the page", () => {
    const joined = appendGroups([pub("Noa", "10:05", ["a", "b"])], [pub("Noa", "10:03", ["c"]), { kind: "entry", entry: entry("d") }]);
    expect(joined).toHaveLength(2);
    expect(joined[0]).toMatchObject({ kind: "publish", count: 3, from: "10:03" });
  });

  it("keeps groups by different people apart", () => {
    expect(appendGroups([pub("Noa", "1", ["a"])], [pub("Amit", "0", ["b"])])).toHaveLength(2);
  });
});

describe("the shape fingerprint (geometryHash)", () => {
  it("reads as 'shape: changed', without its values", () => {
    expect(describeChange({ field: "geometryHash", before: "a1b2", after: "c3d4" })).toEqual({ label: "shape", text: "changed" });
    expect(describeChange({ field: "geometryHash", before: null, after: "c3d4" })).toEqual({ label: "shape", text: "recorded" });
  });
});
