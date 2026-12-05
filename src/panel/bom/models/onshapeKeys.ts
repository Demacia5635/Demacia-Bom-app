/**
 * How an Onshape tab (document, workspace/version/microversion, element) is
 * turned into keys and IDs. One place, so a cache key, a cycle check and a
 * database record ID for the same tab always agree.
 */
import type { OnshapeKey } from "../api/BomApi";
import type { OnshapeBomTable, ParsedOnshapeBomRow } from "../load/OnshapeBom";

type KeyFields = Pick<OnshapeKey, "documentID" | "wvmType" | "wvmID" | "elementID">;

/** The tab of a row or anything else carrying the four key fields. */
export const keyOf = (k: KeyFields): OnshapeKey => ({
  documentID: k.documentID,
  wvmType: k.wvmType,
  wvmID: k.wvmID,
  elementID: k.elementID,
});

/** The tab a BOM line (part or sub-assembly) comes from. */
export const itemKey = (item: ParsedOnshapeBomRow): OnshapeKey => ({
  documentID: item.itemSource.documentId,
  wvmType: item.itemSource.wvmType,
  wvmID: item.itemSource.wvmId,
  elementID: item.itemSource.elementId,
});

/** "doc/w/wvm/elem": request caches and the saved-copy key. */
export const keyString = (k: KeyFields): string => `${k.documentID}/${k.wvmType}/${k.wvmID}/${k.elementID}`;

/** "doc_w_wvm_elem": identifies an assembly in the tree walk (visited / cycle checks). */
export const assemblyKeyId = (k: KeyFields): string => `${k.documentID}_${k.wvmType}_${k.wvmID}_${k.elementID}`;

/**
 * A row's ID, which is also its database record ID: the tab plus the part ID
 * (parts) or the BOM ID (assemblies, see bomIdOf).
 */
export const recordId = (k: KeyFields, entityID: string): string => `${assemblyKeyId(k)}_${entityID}`;

/** The database record a row saves to: its own id, or the part record found by catalog number (row.recordId). */
export const recordIdOf = (row: { id: string; recordId?: string }): string => row.recordId ?? row.id;

/**
 * The BOM ID used in record and row IDs: Onshape's BOM table ID, or the
 * element ID when Onshape gives none. Use it everywhere so they all agree.
 */
export function bomIdOf(bom: Pick<OnshapeBomTable, "id"> | null | undefined, key: Pick<OnshapeKey, "elementID">): string {
  return bom?.id || key.elementID;
}

/** The Onshape page of a tab, on `server` (enterprise users aren't on cad.onshape.com). */
export function buildOnshapeElementURL(server: string | null, key: OnshapeKey): string {
  const base = server || "https://cad.onshape.com";
  return `${base}/documents/${key.documentID}/${key.wvmType}/${key.wvmID}/e/${key.elementID}`;
}
