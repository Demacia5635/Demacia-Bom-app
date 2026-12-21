import { describe, expect, it } from "vitest";
import { filtersHiding, type TableFilters } from "../../../../../extension/panel/bom/rows/hidingFilters";
import { testRow } from "./testRows";

const none: TableFilters = {
  search: "",
  problemsOnly: false,
  hasProblem: false,
  missingNumbersOnly: false,
  hideStandardParts: false,
  hideStandardAssemblies: false,
};
const hiding = (row = testRow({ id: "p", name: "Hex collar", catalogNumber: "2710-3001" }), f: Partial<TableFilters> = {}, above = [] as ReturnType<typeof testRow>[]) =>
  [...filtersHiding(row, above, { ...none, ...f })].sort();

describe("filtersHiding: only what hides the row is turned off (the user's choice, 2026-12-13)", () => {
  it("nothing on: nothing", () => {
    expect(hiding()).toEqual([]);
  });

  it("the search, only when the row doesn't match it", () => {
    expect(hiding(undefined, { search: "collar" })).toEqual([]);
    expect(hiding(undefined, { search: "2710-30" })).toEqual([]);
    expect(hiding(undefined, { search: "drum" })).toEqual(["search"]);
  });

  it("problems only, when the row has no problem", () => {
    expect(hiding(undefined, { problemsOnly: true, hasProblem: true })).toEqual([]);
    expect(hiding(undefined, { problemsOnly: true })).toEqual(["problemsOnly"]);
  });

  it("Show them (no catalog number), when the row has one", () => {
    expect(hiding(undefined, { missingNumbersOnly: true })).toEqual(["missingNumbersOnly"]);
  });

  it("Hide bought items for a bought part; Hide bought assemblies for one inside a bought assembly above", () => {
    const bought = testRow({ id: "b", name: "Hex collar", vendor: "WCP", partType: "purchased" });
    expect(hiding(bought, { hideStandardParts: true })).toEqual(["hideStandardParts"]);
    expect(hiding(undefined, { hideStandardParts: true })).toEqual([]);
    const kit = testRow({ id: "k", isAssembly: true, partType: "purchased" });
    const inKit = testRow({ id: "i", parentId: "k", insideBought: true });
    expect(hiding(inKit, { hideStandardAssemblies: true }, [kit])).toEqual(["hideStandardAssemblies"]);
    expect(hiding(inKit, { hideStandardParts: true }, [kit])).toEqual([]);
  });
});
