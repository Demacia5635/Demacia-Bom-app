/**
 * Which version of its Onshape model each row shows: decides whether saved
 * files, sizes and row images are still current.
 */
import type AssemblyBomRow from "../models/assemblyBomRow";
import { getElementMicroversions } from "../../onshape/onshapeDirect";
import type { Limiter } from "./requestPool";

/** Short, stable fingerprint of a string (FNV-1a), for version keys. */
function fingerprint(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16);
}

/** Model version of each row (by row ID), and of the whole tree. */
export interface ModelVersions {
  /** Parts: their Part Studio's change marker; null when unknown. */
  byRow: Map<string, string | null>;
  /** Fingerprint of every marker in the tree (assembly pictures show parts from across it). */
  tree: string | null;
  /**
   * By sub-assembly row ID: the fingerprint of its own marker and everything
   * under it (null when one is unknown). Its picture is made again only when
   * this changes, not whenever anything else in the robot does.
   */
  bySubtree?: Map<string, string | null>;
}

/** Fingerprint of a set of markers (null when one is unknown). */
const markersFingerprint = (markers: (string | null | undefined)[]): string | null =>
  markers.every(Boolean) ? `tree:${fingerprint([...new Set(markers as string[])].sort().join(","))}` : null;

/** Each sub-assembly's own fingerprint: its marker and its rows', at any depth (bySubtree). */
export function subtreeVersions(rows: readonly AssemblyBomRow[], byRow: ReadonlyMap<string, string | null>): Map<string, string | null> {
  const children = new Map<string, string[]>();
  for (const r of rows) {
    if (r.parentId == null) continue;
    const list = children.get(r.parentId) ?? [];
    if (!list.includes(r.id)) list.push(r.id);
    children.set(r.parentId, list);
  }
  const out = new Map<string, string | null>();
  for (const r of rows) {
    if (!r.isAssembly || out.has(r.id)) continue;
    const seen = new Set<string>([r.id]);
    const queue = [r.id];
    while (queue.length) for (const child of children.get(queue.shift()!) ?? []) if (!seen.has(child)) (seen.add(child), queue.push(child));
    out.set(r.id, markersFingerprint([...seen].map((id) => byRow.get(id))));
  }
  return out;
}

/** The version an assembly's saved picture is compared with: its own subtree's, else the whole tree's. */
export const assemblyPictureVersion = (row: Pick<AssemblyBomRow, "id">, versions: ModelVersions): string | null =>
  versions.bySubtree?.has(row.id) ? versions.bySubtree.get(row.id) ?? null : versions.tree;

/**
 * Current model versions for a tree: one request per document workspace in
 * it for its tabs' change markers (versions and microversions never change).
 */
export async function computeModelVersions(rows: AssemblyBomRow[], limit: Limiter): Promise<ModelVersions> {
  const workspaces = new Map<string, Promise<Map<string, string> | null>>();
  for (const r of rows) {
    const key = `${r.documentID}/${r.wvmID}`;
    if (r.wvmType === "w" && !workspaces.has(key)) {
      workspaces.set(key, limit(() => getElementMicroversions(r.documentID, r.wvmID)).catch(() => null));
    }
  }
  const markers = new Map<string, Map<string, string> | null>();
  for (const [key, request] of workspaces) markers.set(key, await request);

  const modelVersion = (r: AssemblyBomRow): string | null =>
    r.wvmType !== "w"
      ? `${r.wvmType}:${r.wvmID}` // versions/microversions never change
      : markers.get(`${r.documentID}/${r.wvmID}`)?.get(r.elementID) ?? null;

  const byRow = new Map<string, string | null>(rows.map((r) => [r.id, modelVersion(r)]));
  const tree = markersFingerprint([...byRow.values()]);
  return { byRow, tree, bySubtree: subtreeVersions(rows, byRow) };
}

/**
 * Version a part's saved files were made from: its model version plus its
 * configuration (a configured part's files depend on both). null when unknown.
 */
export function partFilesVersion(row: AssemblyBomRow, versions: ModelVersions): string | null {
  const model = versions.byRow.get(row.id);
  return model ? `${model}|${row.configuration ?? ""}` : null;
}

/**
 * The current model version of every row image, for the image store
 * (imageCache.ts). Parts use their Part Studio's marker; assemblies the tree
 * fingerprint. Images with an unknown version aren't stored.
 */
export async function computeImageVersions(rows: AssemblyBomRow[], limit: Limiter, known?: ModelVersions): Promise<Map<string, string>> {
  const { byRow, tree } = known ?? (await computeModelVersions(rows, limit));
  const versions = new Map<string, string>();
  for (const r of rows) {
    const version = r.isAssembly ? tree : byRow.get(r.id);
    if (r.avatar && version) versions.set(r.avatar, version);
  }
  return versions;
}
