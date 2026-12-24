import type { PartType } from "../../../../shared/util/parts/partType";
import type { RowData } from "../../../../shared/table/Table";

export default interface WorkOrderTableRow extends RowData {
    avatar: string;
    /** "Last updated": when the part's revision last changed (Part.revisionAt), "—" for bought items. */
    lastUpadte: Date | string;
    productionMakingOwner: string;
    catalogNumber: string;
    /** As shown (revisionLabel): the part's revision, "—" for standard parts. */
    revision?: string;
    name: string;
    /** The part's designer (its engineer field), read from the part record; shown only. */
    designer: string;
    /** Bounding box from Onshape, e.g. "25 × 8 × 8 mm" (shared/util/parts/partSize); "" when unknown. */
    size?: string;
    quantityTotal: number;
    statusCode: string;
    approxArrivalDate: string;     
    manufacturingMethod: string;  
    material: string;
    Priority: string;             
    comments: string;
    links: string;
    onshapeURL: string;
    exportSTL: string;
    exportParasolid: string;
    vendor: string;
    /** Onshape Standard Content (screws, nuts...): purchased, so its name and method are fixed. */
    isStandardContent?: boolean;
    /** The older hand tick, still stored: with no stored partType, partTypeOf reads it as Purchased. */
    markedStandard?: boolean;
    /** Regular / Standard / Purchased (#44): the stored type, or partTypeOf's for older records. */
    partType?: PartType;
    /** The part's ID (rows are keyed by work order + part). */
    partID?: string;
    /** Set (as shown in the table) when the part is in a CNC group; its links are then the group's (cncGroups.ts). */
    cncGroupID?: string;
}