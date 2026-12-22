/**
 * The top assembly's own catalog number goes to Onshape on Publish BOM, as
 * its rows' do (the user's rule, 2026-12-22): one element-metadata write for
 * the loaded top element. Only in a workspace (a version can't be changed),
 * never to empty it, and only when it differs from what Onshape has.
 */
import type { OnshapeKey } from "../api/bomApi";

/** The number to write, or null when nothing should be sent. */
export function topNumberToWrite(formNumber: unknown, rootKey: Pick<OnshapeKey, "wvmType">, onshapeNumber: unknown): string | null {
  const number = String(formNumber ?? "").trim();
  if (!number || rootKey.wvmType !== "w") return null;
  return number === String(onshapeNumber ?? "").trim() ? null : number;
}
