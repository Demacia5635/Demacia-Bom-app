import type { BomModel, PartModel } from "../../../shared/util/misc/models";
import type BomTableRow from "../../../shared/util/misc/bomTableRow";
import { recordImageSrc } from "../../../shared/util/parts/recordImage";
import { partDisplayName } from "../../util/partDisplayName";
import { revisionLabel } from "../../util/partRevision";
import { kgToGrams } from "../../util/mass";
import { partTypeOf } from "../../../shared/util/parts/partType";

/**
 * Table rows for parts and sub-assemblies, shared by the BOM page and the
 * Item Master table (#49). The description isn't shown on the website (#51).
 */

/** A sub-assembly's row: `rowId` its path from the root (structured), or its BOM id (flattened, a bought item). */
export function subAssemblyRow(record: BomModel | null, bomId: string, rowId: string, parentId: string | null, quantity: number, isExpanded: boolean): BomTableRow {
  return {
    id: rowId,
    parentId,
    isExpanded,
    isSubAssembly: true,
    subBomId: bomId,
    avatar: recordImageSrc(record),
    name: partDisplayName(record, bomId),
    catalogNumber: record?.catalogNumber || "",
    revision: "—", // parts have revisions; assemblies don't
    description: "",
    engineer: record?.engineer || "",
    material: "-",
    mass: 0,
    price: 0,
    quantity,
    comments: record?.comments || "",
    documentID: record?.onshapeID?.documentID || "",
    wvmType: record?.onshapeID?.wvmType || "w",
    wvmID: record?.onshapeID?.wvmID || "",
    elementID: record?.onshapeID?.elementID || "",
    entityID: record?.onshapeID?.bomID || record?.id || bomId,
    onshapeURL: record?.onshapeURL || "",
    exportSTL: "",
    exportParasolid: "",
    vendor: record?.vendor || "",
    markedStandard: !!record?.markedStandard,
    partType: partTypeOf(record),
  };
}

/** A part's row (its id is the part id, so an edit shows on every row of that part). A part missing from the database shows with its id. */
export function partRecordRow(part: PartModel, partId: string, parentId: string | null, quantity: number): BomTableRow {
  return {
    id: `part-${partId}`,
    parentId,
    isExpanded: false,
    isSubAssembly: false,
    avatar: recordImageSrc(part),
    name: partDisplayName(part, partId),
    catalogNumber: part.catalogNumber || "",
    revision: revisionLabel(part),
    description: "", // not shown on the website (#51)
    engineer: part.engineer || "",
    material: part.material || "",
    mass: kgToGrams(part.mass), // shown in grams; stored in kg
    size: part.size || "",
    price: part.price || 0,
    quantity,
    comments: part.comments || "",
    documentID: part.onshapeID?.documentID || "",
    wvmType: part.onshapeID?.wvmType || "w",
    wvmID: part.onshapeID?.wvmID || "",
    elementID: part.onshapeID?.elementID || "",
    entityID: partId,
    onshapeURL: part.onshapeURL || "",
    exportSTL: part.stlLink || "",
    exportParasolid: part.parasolidLink || "",
    vendor: part.vendor || "",
    isStandardContent: !!part.isStandardContent,
    markedStandard: !!part.markedStandard,
    partType: partTypeOf(part),
  };
}
