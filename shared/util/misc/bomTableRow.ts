import type { RowData } from "../../table/Table";
import type { PartType } from "../parts/partType";

export default interface BomTableRow extends RowData {
  avatar: string;
  name: string;
  catalogNumber: string;
  /** As shown (revisionLabel): the server's number, "—" for standard parts and sub-assemblies. */
  revision: string;
  description: string;
  engineer: string;
  material: string;
  /** In grams (the part stores kg: util/mass.ts); 0 = not set. */
  mass: number;
  /** Bounding box from Onshape, e.g. "25 × 8 × 8 mm" (shared/util/parts/partSize); "" when unknown. */
  size?: string;
  price: number;
  quantity: number;
  comments: string;
  documentID: string;
  wvmType: string;
  wvmID: string;
  elementID: string;
  entityID: string;
  onshapeURL: string;
  exportSTL: string;
  exportParasolid: string;
  vendor: string;
  /** Onshape Standard Content (screws, nuts...): bought, so its details aren't editable. */
  isStandardContent?: boolean;
  /** The older hand tick, still stored: with no stored partType, partTypeOf reads it as Purchased. */
  markedStandard?: boolean;
  /** Regular / Standard / Purchased (#44): the stored type, or partTypeOf's for older records. */
  partType?: PartType;
  isSubAssembly?: boolean;
  subBomId?: string;
}

