import { afterEach, describe, expect, it } from "vitest";
import { PRODUCER_PREFIXES, producerOf, shownDesigner, STANDARD_PART_ENGINEER } from "../../../../shared/util/parts/producer";
import { designerText, strings } from "../../../../shared/util/parts/designer.strings";
import { setLanguage } from "../../../../shared/i18n/language";
import { buildBomColumns, englishT as bomEnglishT } from "../../../../web/pages/bom/BomColumns";
import { designerOfRow, englishT as woEnglishT, workOrderColumns } from "../../../../web/pages/workOrder/table/WorkOrderColumns";
import { shownText } from "../../../../shared/table/cellGrid";
import { csvCellValue } from "../../../../web/util/export/exportCsv";
import type BomTableRow from "../../../../shared/util/misc/bomTableRow";
import type WorkOrderTableRow from "../../../../web/pages/workOrder/table/WorkOrderTableRow";

afterEach(() => setLanguage("en"));

const purchased = { partType: "purchased" };

describe("producerOf: a purchased item's maker", () => {
  it("the vendor field first, by its short name; an unknown vendor as saved", () => {
    expect(producerOf({ ...purchased, vendor: "West Coast Products", catalogNumber: "am-2235a" })).toBe("WCP");
    expect(producerOf({ ...purchased, vendor: "  Swerve Drive Specialties " })).toBe("SDS");
    expect(producerOf({ ...purchased, vendor: "REV Robotics" })).toBe("REV");
    expect(producerOf({ ...purchased, vendor: "The Thrifty Bot" })).toBe("TTB");
    expect(producerOf({ ...purchased, vendor: "AndyMark" })).toBe("AndyMark");
    expect(producerOf({ ...purchased, vendor: "Kraken Motors Ltd" })).toBe("Kraken Motors Ltd");
  });

  it("else the catalog number's prefix (the makers found on the saved records)", () => {
    expect(producerOf({ ...purchased, catalogNumber: "am-2235a" })).toBe("AndyMark");
    expect(producerOf({ ...purchased, catalogNumber: "WCP-0123" })).toBe("WCP");
    expect(producerOf({ ...purchased, catalogNumber: "REV-41-1300" })).toBe("REV");
    expect(producerOf({ ...purchased, catalogNumber: "ttb-1" })).toBe("TTB");
    expect(producerOf({ ...purchased, catalogNumber: "sds-mk4i" })).toBe("SDS");
    expect(Object.keys(PRODUCER_PREFIXES)).toEqual(expect.arrayContaining(["am", "wcp", "rev", "ttb", "sds", "ctre", "vex"]));
  });

  it("placeholder vendors (N/A, Generic, Custom) name nobody", () => {
    for (const vendor of ["N/A", "Generic", "Custom", "", " "]) expect(producerOf({ ...purchased, vendor, catalogNumber: "am-1" })).toBe("AndyMark");
    expect(producerOf({ ...purchased, vendor: "N/A", catalogNumber: "n/a" })).toBe("");
  });

  it("an unknown or team prefix, or none: nobody", () => {
    expect(producerOf({ ...purchased, catalogNumber: "fr8zz-hex" })).toBe("");
    expect(producerOf({ ...purchased, catalogNumber: "2710-4201" })).toBe("");
    expect(producerOf({ ...purchased, catalogNumber: "" })).toBe("");
  });
});

describe("shownDesigner / designerText", () => {
  it("purchased: producer, else a generic purchased item", () => {
    expect(shownDesigner({ ...purchased, vendor: "AndyMark", engineer: "Dana" })).toEqual({ kind: "producer", name: "AndyMark" });
    expect(designerText({ ...purchased, engineer: STANDARD_PART_ENGINEER })).toBe("Generic Purchased Item");
  });

  it("older records typed by the hand tick (no partType) count as purchased", () => {
    expect(designerText({ markedStandard: true, isStandardContent: true, catalogNumber: "am-2235a", engineer: STANDARD_PART_ENGINEER })).toBe("AndyMark");
  });

  it("standard items stay Standard Item; regular parts keep their designer", () => {
    expect(designerText({ partType: "standard", vendor: "McMaster", engineer: STANDARD_PART_ENGINEER })).toBe("Standard Item");
    expect(designerText({ isStandardContent: true })).toBe("Standard Item");
    expect(designerText({ partType: "regular", engineer: "Riley Demo", vendor: "AndyMark" })).toBe("Riley Demo");
    expect(designerText({ partType: "regular", engineer: "" })).toBe("");
  });

  it("Hebrew on a Hebrew page; English when asked (CSV, PDF)", () => {
    setLanguage("he");
    expect(designerText({ ...purchased })).toBe(strings.he.genericPurchased);
    expect(designerText({ partType: "standard" })).toBe("פריט סטנדרטי");
    expect(designerText({ ...purchased }, true)).toBe("Generic Purchased Item");
  });
});

describe("the Designer column everywhere", () => {
  const bomRow = { id: "r", partType: "purchased", engineer: "", vendor: "", catalogNumber: "am-2235a" } as unknown as BomTableRow;

  it("BOM tables, Item Master and Standard items: the cell and the CSV show the producer, even with no designer saved", () => {
    const col = buildBomColumns().find((c) => c.key === "engineer")!;
    expect(shownText(col, "", bomRow)).toBe("AndyMark");
    expect(csvCellValue(buildBomColumns(bomEnglishT).find((c) => c.key === "engineer")!, bomRow)).toBe("AndyMark");
  });

  it("the CSV stays English on a Hebrew page", () => {
    setLanguage("he");
    const csvCol = buildBomColumns(bomEnglishT).find((c) => c.key === "engineer")!;
    expect(csvCellValue(csvCol, { ...bomRow, catalogNumber: "" })).toBe("Generic Purchased Item");
  });

  it("work orders: the table, cards, PDF (designerOfRow) and CSV", () => {
    const row = { id: "w", partType: "purchased", designer: "", vendor: "REV Robotics", catalogNumber: "" } as unknown as WorkOrderTableRow;
    expect(designerOfRow(row)).toBe("REV");
    expect(csvCellValue(workOrderColumns(woEnglishT).find((c) => c.key === "designer")!, row)).toBe("REV");
    expect(designerOfRow({ ...row, partType: "regular", designer: "Casey Test" })).toBe("Casey Test");
  });
});
