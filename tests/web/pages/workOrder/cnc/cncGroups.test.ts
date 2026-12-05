import { describe, expect, it } from "vitest";
import { applyCncGroups, combinedLinks, isCncCandidate, largestSharingGroup, partSides, partThickness, sharedSide, suggestCncGroups, toCncGroups } from "../../../../../web/pages/workOrder/cnc/cncGroups";
import type WorkOrderTableRow from "../../../../../web/pages/workOrder/table/WorkOrderTableRow";

const row = (partID: string, extra: Partial<WorkOrderTableRow> = {}): WorkOrderTableRow => ({
  id: `wo-part-${partID}`,
  parentId: null,
  isExpanded: false,
  partID,
  name: partID.toUpperCase(),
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
    expect(isCncCandidate(row("a", { vendor: "ACME" }))).toBe(false);
    expect(isCncCandidate(row("a", { manufacturingMethod: "Printed" }))).toBe(false);
    expect(isCncCandidate(row("a", { markedStandard: true }))).toBe(false);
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

  it("finds a shared side that isn't the thickness", () => {
    // 50 and 150 are shared: mergeable, even though the thicknesses differ.
    expect(sharedSide([sized("a", "3 × 50 × 150 mm"), sized("b", "4 × 50 × 150 mm")])).toBe(150);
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

  it("only suggests sets that share a side (the same thickness)", () => {
    const rows = [sized("a", "100 × 50 × 6 mm"), sized("b", "80 × 40 × 6 mm"), sized("c", "80 × 40 × 8 mm")];
    for (const sug of suggestCncGroups(rows, new Set())) {
      expect(sharedSide(rows.filter((r) => sug.partIDs.includes(r.partID!)))).not.toBeNull();
    }
  });
});
