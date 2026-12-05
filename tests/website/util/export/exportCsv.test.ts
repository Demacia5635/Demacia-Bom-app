import { describe, expect, it } from "vitest";
import { csvField } from "../../../../src/website/util/export/exportCsv";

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
