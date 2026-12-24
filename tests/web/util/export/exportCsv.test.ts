import { describe, expect, it } from "vitest";
import { csvCellValue, csvField } from "../../../../web/util/export/exportCsv";
import { buildBomColumns, englishT as bomEnglishT } from "../../../../web/pages/bom/BomColumns";
import { englishT as woEnglishT, workOrderColumns } from "../../../../web/pages/workOrder/table/WorkOrderColumns";
import { STANDARD_PART_ENGINEER } from "../../../../web/util/standardItems";
import type BomTableRow from "../../../../shared/util/misc/bomTableRow";
import { setLanguage } from "../../../../shared/i18n/language";

describe("csvField", () => {
  it("prefixes text that a spreadsheet would run as a formula", () => {
    expect(csvField("=HYPERLINK(\"http://x\")")).toBe(`"'=HYPERLINK(""http://x"")"`);
    expect(csvField("+1+1")).toBe("'+1+1");
    expect(csvField("-2+3")).toBe("'-2+3");
    expect(csvField("@SUM(A1)")).toBe("'@SUM(A1)");
    expect(csvField("\tcmd")).toBe("'\tcmd");
    expect(csvField("\rcmd")).toBe(`"'\rcmd"`);
  });

  it("leaves numbers and ordinary text alone", () => {
    expect(csvField(-3)).toBe("-3");
    expect(csvField(12)).toBe("12");
    expect(csvField("9901-0000 Drivetrain")).toBe("9901-0000 Drivetrain");
    expect(csvField("a=b")).toBe("a=b");
    expect(csvField(null)).toBe("");
    expect(csvField("a, b")).toBe(`"a, b"`);
  });
});

describe("csvCellValue: each cell as the table shows it", () => {
  const bomColumns = buildBomColumns(bomEnglishT);
  const col = (key: string) => bomColumns.find((c) => c.key === key)!;
  const row = { id: "r1", name: "=cmd", partType: "purchased", engineer: STANDARD_PART_ENGINEER, quantity: 4, mass: 0 } as unknown as BomTableRow;

  it("a part type is its label, not its stored key", () => {
    expect(csvCellValue(col("partType"), row)).toBe("Purchased");
    expect(csvCellValue(col("partType"), { ...row, partType: "regular" })).toBe("Regular part");
    expect(csvCellValue(col("partType"), { ...row, partType: "standard" })).toBe("Standard");
  });

  it("a standard item's designer is shown as Standard Item; a purchased one's as its producer", () => {
    expect(csvCellValue(col("engineer"), { ...row, partType: "standard" })).toBe("Standard Item");
    expect(csvCellValue(col("engineer"), { ...row, catalogNumber: "wcp-0123" } as BomTableRow)).toBe("West Coast Products");
  });

  it("numbers stay numbers; a blank zero is empty, as in the table", () => {
    expect(csvCellValue(col("quantity"), row)).toBe(4);
    expect(csvCellValue(col("mass"), row)).toBe("");
    expect(csvCellValue(col("mass"), { ...row, mass: 12 })).toBe(12);
  });

  it("ticks are TRUE / FALSE", () => {
    const tick = { key: "done", label: "Done", type: "boolean" } as const;
    expect(csvCellValue(tick, { id: "x", done: true } as never)).toBe("TRUE");
    expect(csvCellValue(tick, { id: "x" } as never)).toBe("FALSE");
  });

  it("the shown text still gets the formula guard", () => {
    expect(csvField(csvCellValue(col("name"), row))).toBe("'=cmd");
  });

  it("a work order's choices are in English with English columns, even with the page in Hebrew", () => {
    setLanguage("he");
    try {
      const woColumns = workOrderColumns(woEnglishT);
      const method = woColumns.find((c) => c.key === "manufacturingMethod")!;
      expect(csvCellValue(method, { id: "w", manufacturingMethod: "Externally produced" } as never)).toBe("Outsourced");
      // The page's own columns show the page's language.
      const shown = workOrderColumns().find((c) => c.key === "manufacturingMethod")!;
      expect(csvCellValue(shown, { id: "w", manufacturingMethod: "Purchased" } as never)).toBe("נקנה");
    } finally {
      setLanguage("en");
    }
  });
});
