import { describe, expect, it } from "vitest";
import { BOM_SAVED_PART_FIELDS, ONSHAPE_ONLY_FIELDS, PART_PORTAL_FIELDS } from "../../../web/util/partEditFields";
import BomColumns from "../../../web/pages/bom/BomColumns";
import WorkOrderColumns from "../../../web/pages/workOrder/table/WorkOrderColumns";
import type BomTableRow from "../../../shared/util/misc/bomTableRow";

const onshapeOnly: readonly string[] = ONSHAPE_ONLY_FIELDS;

describe("mass and size come only from Onshape", () => {
  it("are never saved from the BOM table or Part Portal", () => {
    for (const fields of [BOM_SAVED_PART_FIELDS, PART_PORTAL_FIELDS] as readonly (readonly string[])[]) {
      expect(fields.filter((f) => onshapeOnly.includes(f))).toEqual([]);
    }
  });

  it("are read-only (or absent) in the BOM table, on every row (so paste, fill and Delete skip them too)", () => {
    const made = { isSubAssembly: false, isStandardPart: false } as unknown as BomTableRow;
    const sub = { isSubAssembly: true } as unknown as BomTableRow;
    for (const key of onshapeOnly) {
      const col = BomColumns.find((c) => c.key === key);
      if (!col) continue;
      expect(col.isDisabled?.(made), key).toBe(true);
      expect(col.isDisabled?.(sub), key).toBe(true);
    }
  });

  it("are read-only (or absent) in the work order table", () => {
    for (const key of onshapeOnly) {
      const col = (WorkOrderColumns as { key: string; isDisabled?: (row: never) => boolean }[]).find((c) => c.key === key);
      if (col) expect(col.isDisabled?.({} as never), key).toBe(true);
    }
  });
});

describe("the website edits only comments and price (#42)", () => {
  it("saves only those fields", () => {
    expect([...BOM_SAVED_PART_FIELDS].sort()).toEqual(["comments", "price"]);
    expect([...PART_PORTAL_FIELDS].sort()).toEqual(["comments", "price"]);
  });

  it("the BOM table: only Comments is editable, on part and bought-item rows, never on a sub-assembly row", () => {
    const part = { isSubAssembly: false } as unknown as BomTableRow;
    const bought = { isSubAssembly: false, isStandardContent: true } as unknown as BomTableRow;
    const sub = { isSubAssembly: true } as unknown as BomTableRow;
    const editable = BomColumns.filter((c) => c.type !== "button" && !c.isDisabled?.(part)).map((c) => c.key);
    expect(editable).toEqual(["comments"]);
    const comments = BomColumns.find((c) => c.key === "comments")!;
    expect(comments.isDisabled?.(bought)).toBe(false);
    expect(comments.isDisabled?.(sub)).toBe(true);
  });
});
