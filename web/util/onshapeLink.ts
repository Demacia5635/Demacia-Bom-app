import { safeOnshapeUrl } from "../../shared/util/misc/openExternal";
import { isBoughtType, type PartTypeFields } from "../../shared/util/parts/partType";

/**
 * Where a part or assembly opens in Onshape, the same everywhere (BOM table,
 * work-order table, Part Portal): none for bought items (part type Standard,
 * which lives in Onshape's library, or Purchased), as in the extension. Otherwise the saved link, or one built from
 * the Onshape IDs, and only when it's https on onshape.com.
 */
interface OnshapeLinkSource extends PartTypeFields {
  onshapeURL?: string | null;
  documentID?: string;
  wvmType?: string;
  wvmID?: string;
  elementID?: string;
}

export function onshapeLinkFor(record: OnshapeLinkSource | null | undefined): string | null {
  if (!record || isBoughtType(record)) return null;
  if (record.onshapeURL) return safeOnshapeUrl(record.onshapeURL);
  if (record.documentID && record.wvmID && record.elementID) {
    return safeOnshapeUrl(`https://cad.onshape.com/documents/${record.documentID}/${record.wvmType || "w"}/${record.wvmID}/e/${record.elementID}`);
  }
  return null;
}
