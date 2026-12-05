import { safeOnshapeUrl } from "../../shared/util/misc/openExternal";

/**
 * Where a part or assembly opens in Onshape, the same everywhere (BOM table,
 * work-order table, Part Portal): none for Onshape Standard Content (it lives
 * in Onshape's library, not the team's documents) or items marked standard
 * (bought), as in the extension. Otherwise the saved link, or one built from
 * the Onshape IDs, and only when it's https on onshape.com.
 */
export interface OnshapeLinkSource {
  onshapeURL?: string | null;
  isStandardContent?: boolean;
  markedStandard?: boolean;
  documentID?: string;
  wvmType?: string;
  wvmID?: string;
  elementID?: string;
}

export function onshapeLinkFor(record: OnshapeLinkSource | null | undefined): string | null {
  if (!record || record.isStandardContent || record.markedStandard) return null;
  if (record.onshapeURL) return safeOnshapeUrl(record.onshapeURL);
  if (record.documentID && record.wvmID && record.elementID) {
    return safeOnshapeUrl(`https://cad.onshape.com/documents/${record.documentID}/${record.wvmType || "w"}/${record.wvmID}/e/${record.elementID}`);
  }
  return null;
}
