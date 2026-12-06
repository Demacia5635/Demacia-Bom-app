import { describe, expect, it } from "vitest";
import { withAssembly } from "../../../../web/pages/workOrders/workOrderAssembly";
import { recordImageSrc } from "../../../../shared/util/parts/recordImage";
import type { BomModel, WorkOrderRow } from "../../../../shared/util/misc/models";

const DRIVE_ID = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345";
const wo = (extra: Partial<WorkOrderRow> = {}): WorkOrderRow => ({ id: "w1", name: "Chassis", bomID: "b1", ...extra }) as WorkOrderRow;
const bom = (extra: Partial<BomModel> = {}): BomModel => ({ id: "b1", name: "Chassis", catalogNumber: "9901-1000", ...extra }) as BomModel;

describe("withAssembly (work-order list rows)", () => {
  it("shows the assembly's picture: the row's image still passes recordImageSrc (was 'No image')", () => {
    const row = withAssembly(wo(), bom({ avatarID: DRIVE_ID }));
    expect(recordImageSrc(row)).toBe(`/api/drive/file/id/${DRIVE_ID}`);
  });

  it("the assembly's picture wins over the work order's own", () => {
    const row = withAssembly(wo({ driveFileId: "1OldWorkOrderImage0000000000000000" }), bom({ avatarID: DRIVE_ID }));
    expect(recordImageSrc(row)).toBe(`/api/drive/file/id/${DRIVE_ID}`);
  });

  it("keeps the work order's own picture when the assembly has none", () => {
    const own = "1OldWorkOrderImage0000000000000000";
    expect(recordImageSrc(withAssembly(wo({ driveFileId: own }), bom()))).toBe(`/api/drive/file/id/${own}`);
    expect(recordImageSrc(withAssembly(wo({ driveFileId: own }), undefined))).toBe(`/api/drive/file/id/${own}`);
  });

  it("fills the name and catalog number from the assembly when the work order has none", () => {
    const row = withAssembly(wo({ bomName: undefined, catalogNumber: undefined } as Partial<WorkOrderRow>), bom());
    expect(row.bomName).toBe("Chassis");
    expect(row.catalogNumber).toBe("9901-1000");
  });
});
