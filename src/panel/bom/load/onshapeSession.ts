/**
 * The page's Onshape session: the open element's key, the signed-in user's
 * name, and what a loaded tree is (moved out of BomPage.tsx unchanged).
 */
import type { BomModel } from "../../../../shared/util/misc/models";
import { onshapeJson } from "../../onshape/onshapeDirect";
import type { useOnshapeContext } from "../../onshape/onshapeHostShim";
import type AssemblyBomRow from "../models/assemblyBomRow";
import type { OnshapeBomTable } from "./onshapeBom";

export function resolveWvm(context: Pick<ReturnType<typeof useOnshapeContext>, "workspaceId" | "versionId">): { wvmType: string; wvmID: string } | null {
  if (context.workspaceId) return { wvmType: "w", wvmID: context.workspaceId };
  if (context.versionId) return { wvmType: "v", wvmID: context.versionId };
  return null;
}

/** What the saved copy of a tree keeps of the root Onshape BOM. */
export function rootBomSummary(bom: OnshapeBomTable | null | undefined) {
  return bom ? { id: bom.id, name: bom.name, description: bom.description || "", partNumber: bom.partNumber || "" } : null;
}

/**
 * Name of the signed-in Onshape user (the default engineer), asked once per
 * panel. "" if Onshape doesn't say; the panel then works as before.
 */
let onshapeUserNamePromise: Promise<string> | null = null;
export function getOnshapeUserName(): Promise<string> {
  onshapeUserNamePromise ??= onshapeJson<{ name?: string }>("/users/sessioninfo")
    .then((info) => String(info?.name ?? "").trim())
    .catch(() => {
      onshapeUserNamePromise = null; // try again next time
      return "";
    });
  return onshapeUserNamePromise;
}

/** A resolved assembly tree: the rows plus the root's database and Onshape records. */
export interface LoadedTree {
  rows: AssemblyBomRow[];
  rootBomDB: BomModel | null;
  rootOnshapeBom: OnshapeBomTable | null;
}
