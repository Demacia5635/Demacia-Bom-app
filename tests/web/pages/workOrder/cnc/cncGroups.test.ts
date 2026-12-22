import { describe, expect, it } from "vitest";
import { applyCncGroups, cncMaterial, cncMergeCheck, combinedLinks, isCncCandidate, largestSharingGroup, partSides, partThickness, sharedSide, suggestCncGroups, toCncGroups } from "../../../../../web/pages/workOrder/cnc/cncGroups";
import type WorkOrderTableRow from "../../../../../web/pages/workOrder/table/WorkOrderTableRow";

const row = (partID: string, extra: Partial<WorkOrderTableRow> = {}): WorkOrderTableRow => ({
  id: `wo-part-${partID}`,
  parentId: null,
  isExpanded: false,
  partID,
  name: partID.toUpperCase(),
  designer: "",
  avatar: "",
  lastUpadte: "",
  productionMakingOwner: "",
  catalogNumber: "",
  quantityTotal: 1,
  statusCode: "In Planning",
  approxArrivalDate: "",
  manufacturingMethod: "Manual",
  material: "Aluminum 6061",
  Priority: "Medium",
  comments: "",
  links: "",
  onshapeURL: "",
  exportSTL: "",
  exportParasolid: "",
  vendor: "",
  size: "100 × 50 × 6 mm",
  ...extra,
});

describe("partThickness", () => {
  it("is the smallest side of a size", () => {
    expect(partThickness("25 × 8 × 6.4 mm")).toBe(6.4);
    expect(partThickness("")).toBeNull();
    expect(partThickness(undefined)).toBeNull();
  });
});

describe("isCncCandidate", () => {
  it("leaves out bought parts and lathed / printed ones", () => {
    expect(isCncCandidate(row("a"))).toBe(true);
    expect(isCncCandidate(row("a", { partType: "purchased" }))).toBe(false);
    expect(isCncCandidate(row("a", { partType: "standard" }))).toBe(false);
    expect(isCncCandidate(row("a", { manufacturingMethod: "Printed" }))).toBe(false);
    // A vendor alone no longer makes it bought (#44).
    expect(isCncCandidate(row("a", { vendor: "ACME" }))).toBe(true);
  });
});

describe("suggestCncGroups", () => {
  it("groups same thickness (to 0.1 mm) and material, two or more, not yet grouped", () => {
    const rows = [
      row("a"),
      row("b", { size: "30 × 20 × 6.04 mm" }),
      row("c", { material: "Steel" }),
      row("d", { size: "" }),
      row("e"),
    ];
    const suggestions = suggestCncGroups(rows, new Set(["e"]));
    expect(suggestions).toEqual([{ label: "6 mm · Aluminum 6061", partIDs: ["a", "b"], names: ["A", "B"] }]);
  });
});

describe("applyCncGroups", () => {
  it("puts a group's parts together with the group's links, where its first part was", () => {
    const rows = [row("a", { links: "own-a" }), row("b"), row("c", { links: "own-c" })];
    const shown = applyCncGroups(rows, [{ id: "g1", partIDs: ["a", "c"], links: "group" }]);
    expect(shown.map((r) => [r.partID, r.links, r.cncGroupID ?? null])).toEqual([["a", "group", "g1"], ["c", "group", "g1"], ["b", "", null]]);
    expect(rows[0].links).toBe("own-a"); // the rows themselves keep their own links
  });
});

describe("combinedLinks and toCncGroups", () => {
  it("joins members' links without repeats", () => {
    expect(combinedLinks([row("a", { links: "x" }), row("b", { links: " x " }), row("c", { links: "y" })])).toBe("x y");
  });

  it("fills in missing fields", () => {
    expect(toCncGroups([{ id: "g" }])).toEqual([{ id: "g", partIDs: [], links: "" }]);
    expect(toCncGroups(undefined)).toEqual([]);
  });
});

describe("CNC merge rule: a shared dimension", () => {
  const sized = (id: string, size: string) => row(id, { size });

  it("reads a size's three sides in mm, else null", () => {
    expect(partSides("150 × 50 × 3 mm")).toEqual([150, 50, 3]);
    expect(partSides("")).toBeNull();
    expect(partSides(undefined)).toBeNull();
    expect(partSides("6 × 2 in")).toBeNull();
  });

  it("merges parts that share a side on any axis (the user's example)", () => {
    expect(sharedSide([sized("a", "3 × 50 × 150 mm"), sized("b", "50 × 3 × 200 mm"), sized("c", "500 × 200 × 3 mm")])).toBe(3);
  });

  it("counts only a shared side of 10 mm or less", () => {
    // 50 and 150 are shared, but they aren't a thickness: no merge.
    expect(sharedSide([sized("a", "3 × 50 × 150 mm"), sized("b", "4 × 50 × 150 mm")])).toBeNull();
    // A shared side that isn't the smallest still counts when it's 10 mm or less.
    expect(sharedSide([sized("a", "3 × 8 × 150 mm"), sized("b", "8 × 60 × 70 mm")])).toBe(8);
  });

  it("counts 10 mm itself, within 0.05 mm: 10 and 10.04 yes, 10.1 no", () => {
    expect(sharedSide([sized("a", "10 × 50 × 150 mm"), sized("b", "10 × 60 × 70 mm")])).toBe(10);
    expect(sharedSide([sized("a", "10.04 × 50 × 150 mm"), sized("b", "10.04 × 60 × 70 mm")])).toBe(10.04);
    expect(sharedSide([sized("a", "10.1 × 50 × 150 mm"), sized("b", "10.1 × 60 × 70 mm")])).toBeNull();
  });

  it("picks the smallest when several shared sides qualify", () => {
    expect(sharedSide([sized("a", "3 × 6 × 150 mm"), sized("b", "6 × 3 × 70 mm")])).toBe(3);
  });

  it("refuses parts with no side in common", () => {
    expect(sharedSide([sized("a", "3 × 50 × 150 mm"), sized("b", "4 × 60 × 160 mm")])).toBeNull();
    // Each pair shares something, but nothing is shared by all three.
    expect(sharedSide([sized("a", "3 × 50 × 150 mm"), sized("b", "3 × 60 × 160 mm"), sized("c", "4 × 60 × 150 mm")])).toBeNull();
  });

  it("matches sides within 0.05 mm, not further", () => {
    expect(sharedSide([sized("a", "3 × 50 × 150 mm"), sized("b", "3.0001 × 70 × 80 mm")])).toBe(3);
    expect(sharedSide([sized("a", "3 × 50 × 150 mm"), sized("b", "3.05 × 70 × 80 mm")])).toBe(3);
    expect(sharedSide([sized("a", "3 × 50 × 150 mm"), sized("b", "3.1 × 70 × 80 mm")])).toBeNull();
  });

  it("can't check a part of unknown size", () => {
    expect(sharedSide([sized("a", "3 × 50 × 150 mm"), sized("b", "")])).toBeNull();
  });

  it("offers the biggest set of a mixed selection that shares a side", () => {
    const rows = [
      sized("a", "3 × 50 × 150 mm"),
      sized("b", "50 × 3 × 200 mm"),
      sized("c", "500 × 200 × 3 mm"),
      sized("d", "8 × 70 × 90 mm"),
      sized("e", ""),
    ];
    const group = largestSharingGroup(rows);
    expect(group?.side).toBe(3);
    expect(group?.rows.map((r) => r.partID)).toEqual(["a", "b", "c"]);
    expect(largestSharingGroup([sized("a", "3 × 50 × 150 mm"), sized("d", "8 × 70 × 90 mm")])).toBeNull();
  });

  it("only suggests sets that share a side of 10 mm or less (the same thickness)", () => {
    const rows = [sized("a", "100 × 50 × 6 mm"), sized("b", "80 × 40 × 6 mm"), sized("c", "80 × 40 × 8 mm")];
    const suggestions = suggestCncGroups(rows, new Set());
    expect(suggestions).toHaveLength(1);
    for (const sug of suggestions) {
      expect(sharedSide(rows.filter((r) => sug.partIDs.includes(r.partID!)))).not.toBeNull();
    }
    // Same thickness of 12 mm: not a plate of 10 mm or less, so not suggested.
    expect(suggestCncGroups([sized("d", "100 × 50 × 12 mm"), sized("e", "80 × 40 × 12 mm")], new Set())).toEqual([]);
  });
});

describe("CNC merge rule: polycarbonate or aluminum, one family", () => {
  const part = (id: string, material: string, size = "100 × 50 × 3 mm") => row(id, { material, size });

  it("knows the families, alloy spellings included", () => {
    for (const m of ["Polycarbonate", "polycarbonate", "Lexan", "PC", "PC sheet"]) expect(cncMaterial(m)).toBe("polycarbonate");
    for (const m of ["Aluminum", "Aluminum 6061", "Aluminium 7075", "ALUMINUM 5052", "Al 6061", "Al6061", "6061-T6"]) expect(cncMaterial(m)).toBe("aluminum");
    for (const m of ["", "Steel 1018", "Delrin", "PLA", "TPU", "PC-ABS", "ABS", undefined]) expect(cncMaterial(m)).toBeNull();
  });

  it("doesn't offer other materials", () => {
    expect(cncMergeCheck([part("a", "Steel 1018"), part("b", "Steel 1018")])).toMatchObject({ ok: false, reason: "Only polycarbonate or aluminum parts can be CNC merged" });
    expect(largestSharingGroup([part("a", "Delrin"), part("b", "Delrin")])).toBeNull();
    expect(suggestCncGroups([part("a", "Steel 4140"), part("b", "Steel 4140")], new Set())).toEqual([]);
  });

  it("doesn't merge polycarbonate with aluminum", () => {
    expect(cncMergeCheck([part("a", "Polycarbonate"), part("b", "Aluminum 6061")])).toMatchObject({ ok: false });
    // A mixed range: the bigger family is offered, the other left out.
    const group = largestSharingGroup([part("a", "Polycarbonate"), part("b", "Aluminum 6061"), part("c", "Aluminium 7075"), part("d", "PC"), part("e", "Al 6061")]);
    expect(group?.rows.map((r) => r.partID)).toEqual(["b", "c", "e"]);
  });

  it("merges different alloys of one family", () => {
    expect(cncMergeCheck([part("a", "Aluminum 6061"), part("b", "Al 7075")])).toEqual({ ok: true, side: 3, material: "aluminum" });
    expect(cncMergeCheck([part("a", "Polycarbonate"), part("b", "Lexan")])).toEqual({ ok: true, side: 3, material: "polycarbonate" });
  });
});
