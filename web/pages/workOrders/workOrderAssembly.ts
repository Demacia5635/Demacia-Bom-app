import type { BomModel, WorkOrderRow } from "../../../shared/util/misc/models";
import { recordImageSrc } from "../../../shared/util/parts/recordImage";

/**
 * A work-order list row with its assembly's name, catalog number and picture
 * (the work order's own only when they're missing). The picture is copied as
 * stored (a Drive file ID or a data: image), not as a ready src: the table
 * runs recordImageSrc on the row, which shows only those two forms (L9), so a
 * /api/drive/... path put here would show "No image".
 */
export function withAssembly(wo: WorkOrderRow, bom: BomModel | undefined): WorkOrderRow {
  if (!bom) return wo;
  return {
    ...wo,
    bomName: wo.bomName || bom.name,
    catalogNumber: wo.catalogNumber || bom.catalogNumber,
    // The assembly's current picture (all four fields, so the work order's own
    // never wins over it); the work order's own only when the assembly has none.
    ...(recordImageSrc(bom)
      ? { driveFileId: bom.driveFileId, avatarID: bom.avatarID, imageUrl: bom.imageUrl, thumbnailURL: undefined }
      : {}),
  } as WorkOrderRow;
}
