import { isBoughtType, type PartType } from "../parts/partType";

interface OnshapeID {
  documentID: string;
  wvmType: string;
  wvmID: string;
  elementID: string;
}

export interface BomModel {
  id: string;
  name?: string;
  description?: string;
  catalogNumber?: string;
  engineer?: string;
  comments?: string;
  onshapeURL?: string;
  avatarID?: string;
  onshapeID?: OnshapeID & { bomID: string};
  parts: { partID: string; quantity: number }[];
  subAssemblies: { bomID: string; quantity: number }[];
  vendor?: string;
  /** Model version the saved thumbnail was rendered from. */
  filesModelVersion?: string;
  /** The older hand tick (still stored): read as Purchased when partType is missing (partType.ts). */
  markedStandard?: boolean;
  /** Regular, Standard or Purchased (shared/util/parts/partType.ts); absent on older records (partTypeOf derives it). Standard/Purchased: bought whole, its insides aren't used. */
  partType?: PartType;
  projectCatalogNumber?: string;
  /** Older image fields (recordImage.ts); new records use avatarID. */
  driveFileId?: string;
  imageUrl?: string;
  /** ISO date string (dates arrive as text in JSON). */
  updatedAt?: string;
  /** Who saved it last (X-Updated-By: an Onshape user name, or "website"), when known. */
  updatedBy?: string;
  /** ISO date string (dates arrive as text in JSON). */
  createdAt?: string;
}

export interface PartModel {
  id: string;
  name?: string;
  catalogNumber?: string;
  /**
   * Kept by the server: a whole number from 1, raised on every save that
   * changes a made part. None on standard parts; older records may hold a
   * manual text until converted. Never sent in saves.
   */
  revision?: number | string;
  /** When the server last set or raised the revision (ISO date); none on standard parts and on older parts until backfilled. */
  revisionAt?: string;
  description?: string;
  engineer?: string;
  material?: string;
  mass?: number;
  /** Bounding box in Onshape, longest side first, e.g. "25 × 8 × 8 mm" (shared/util/parts/partSize). */
  size?: string;
  price?: number;
  comments?: string;
  onshapeURL?: string;
  avatarID?: string;
  stlLink?: string;
  parasolidLink?: string;
  onshapeID?: OnshapeID & { partID: string};
  vendor?: string;
  /** Onshape Standard Content (screws, nuts, washers...): bought, not made. */
  isStandardContent?: boolean;
  /**
   * The older hand tick (a bearing, a motor...), saved with isStandardContent
   * true as well: still stored; read as Purchased when partType is missing.
   */
  markedStandard?: boolean;
  /**
   * Regular, Standard or Purchased (shared/util/parts/partType.ts); absent on
   * older records (partTypeOf derives it). Also set on the part record a
   * bought sub-assembly is saved as.
   */
  partType?: PartType;
  /** Whether Publish BOM keeps an STL / Parasolid for this part (absent on older records). */
  wantStl?: boolean;
  wantParasolid?: boolean;
  /** Model version the saved thumbnail/STL/Parasolid were made from. */
  filesModelVersion?: string;
  /** Shape fingerprint from the extension (bumps the revision when the shape changes); absent on older records. */
  geometryHash?: string;
  links?: string;
  /**
   * Older production type code, kept on the record (Part.ts): 0 Manual, 1 3D Printed,
   * 2 CNC, 3 Lathe, 4 Milled, 5 Externally made, 6 Purchased externally.
   */
  productionType?: number;
  /** Older image fields (recordImage.ts); new records use avatarID. */
  driveFileId?: string;
  imageUrl?: string;
  /** ISO date string (dates arrive as text in JSON). */
  createdAt?: string;
  /** ISO date string (dates arrive as text in JSON). */
  updatedAt?: string;
  /** Who saved it last (X-Updated-By: an Onshape user name, or "website"), when known. */
  updatedBy?: string;
}

/**
 * Bought rather than made: part type Standard or Purchased (partType.ts; older
 * records: Onshape Standard Content or the old hand tick, partTypeOf). A
 * vendor alone doesn't count (#44).
 */
export function isPurchasedPart(
  part: Pick<PartModel, "partType" | "isStandardContent" | "markedStandard"> | null | undefined
): boolean {
  return isBoughtType(part);
}

export interface WorkOrderPartModel {
  partID: string;
  /**
   * Not used: a work order follows its live BOM, so quantities come from the
   * BOM (WorkOrderDetailsPage). Older work orders still have these stored, and
   * the server schema defaults them; no longer sent on creation.
   */
  quantityTotal?: number;
  /** Not used (nothing records it); see quantityTotal. */
  quantityMade?: number;
  /** A number (older work orders) or a status name such as "In Planning" / "Untracked". */
  statusCode?: number | string;
  /** e.g. "Manual", "CNC", "Purchased". */
  manufacturingMethod?: string;
  /** "High", "Medium", "Low", "Untracked" or "Finished" (stored with a capital P). */
  Priority?: string;
  productionGCOwner?: string;
  productionMakingOwner?: string;
  comments?: string;
  links?: string;
  approxArrivalDate?: string;
  /** ISO date string (dates arrive as text in JSON). */
  updatedAt?: string;
  /** Who saved it last (X-Updated-By: an Onshape user name, or "website"), when known. */
  updatedBy?: string;
  /** ISO date string (dates arrive as text in JSON). */
  createdAt?: string;
}

/**
 * A hidden work order (M4, util/workOrderDeletion.ts): waiting for the admin
 * to approve its deletion, or deleted (the database removes it at purgeAt).
 */
export interface WorkOrderDeletion {
  state: "pending" | "deleted";
  /** ISO */
  requestedAt: string;
  /** Who asked ("" when unknown). */
  requestedBy: string;
  decidedAt?: string;
  decidedBy?: string;
  /** ISO; only when "deleted": the database removes it then. */
  purgeAt?: string;
}

/** A work order as stored (server/models/WorkOrder.ts). */
export interface WorkOrderModel {
  id: string;
  /** From 1000 up, given by the server on create; never changes (#50). Absent on older work orders until the admin numbers them. */
  serialNumber?: number;
  name?: string;
  bomID?: string;
  workOrderOwner?: string;
  description?: string;
  parts?: WorkOrderPartModel[];
  /** Parts cut together in one CNC run, sharing one G-code link (WorkOrder/cncGroups.ts). */
  cncGroups?: { id: string; partIDs: string[]; links?: string }[];
  avatarID?: string;
  comments?: string;
  /** ISO date string (dates arrive as text in JSON). */
  createdAt?: string;
  /** ISO date string (dates arrive as text in JSON). */
  updatedAt?: string;
  /** Who saved it last (X-Updated-By: an Onshape user name, or "website"), when known. */
  updatedBy?: string;
  /** Hidden: waiting for the admin to approve its deletion, or deleted (util/workOrderDeletion.ts). Absent on normal orders. */
  deletion?: WorkOrderDeletion;
}

/**
 * A work order as the list page shows it: the stored record plus what the
 * client fills in from its assembly (not stored), and image fields older
 * records may still have.
 */
export interface WorkOrderRow extends WorkOrderModel {
  bomName?: string;
  catalogNumber?: string;
  driveFileId?: string;
  thumbnailURL?: string;
}
