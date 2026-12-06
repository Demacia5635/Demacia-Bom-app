/**
 * How an Onshape tab (document, workspace/version/microversion, element) is
 * turned into keys and IDs. One place, so a cache key, a cycle check and a
 * database record ID for the same tab always agree.
 */
import type { OnshapeKey } from "../api/bomApi";
import type { OnshapeBomTable, ParsedOnshapeBomRow } from "../load/onshapeBom";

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

/**
 * The configuration a BOM line's instance uses ("" for none or the default):
 * a configured sub-assembly's items are read in it (getBom).
 */
export const instanceConfiguration = (item: Pick<ParsedOnshapeBomRow, "itemSource">): string => {
  const configuration = String(item.itemSource.configuration ?? "").trim();
  return configuration === "default" ? "" : configuration;
};

/**
 * What a configuration adds to a sub-assembly's IDs ("" for none): two
 * configurations of one assembly are two items, with their own rows, record
 * IDs and contents. "_c" + 8 hex characters (FNV-1a of the configuration),
 * so the record ID stays in the server's format (letters, digits, "_").
 */
export function configTag(configuration: string | undefined): string {
  if (!configuration) return "";
  let hash = 0x811c9dc5;
  for (let i = 0; i < configuration.length; i++) {
    hash ^= configuration.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `_c${hash.toString(16).padStart(8, "0")}`;
}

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
