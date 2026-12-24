/**
 * bomApi.ts
 * =============================================================================
 */

import { authHeader, fetchFromApi, updatedByHeader, type ApiError } from "../../../../shared/util/api/ApiService";
import { apiUrl } from "../../../../src/util/backendHost";
import type { BomModel, PartModel } from "../../../../shared/util/misc/models";
import type { OnshapeBomTable } from "../load/onshapeBom";
import * as onshapeDirect from "../../onshape/onshapeDirect";
import type { ResolveItem, ResolveReply } from "../load/partResolver";
import type { MirrorAnswer } from "../rows/mirrorCopies";

/**
 * Headers for the requests that don't go through fetchFromApi (Drive upload /
 * delete): content type, the client secret, and who is saving (ApiService's
 * setUpdatedBy, set from the Onshape user name by BomPage).
 */
function getBomApiHeaders(contentType = "application/json"): Record<string, string> {
  const secret = import.meta.env.VITE_CLIENT_SECRET;
  const headers: Record<string, string> = { ...updatedByHeader(), ...authHeader() };
  if (contentType) {
    headers["Content-Type"] = contentType;
  }
  if (secret) {
    headers["x-client-secret"] = secret;
  }
  return headers;
}

/**
 * GET or POST to our server: fetchFromApi (client secret, X-Updated-By on
 * writes, JSON body and answer, errors as ApiRequestError with the server's
 * message and status).
 */
function requestJson<T>(method: "GET" | "POST", endpoint: string, body?: unknown): Promise<T> {
  return fetchFromApi<T>(endpoint, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
}

export interface OnshapeKey {
  documentID: string;
  wvmType: string;
  wvmID: string;
  elementID: string;
}

const onshapeKeySegment = (k: OnshapeKey) =>
  `/d/${k.documentID}/wvmT/${k.wvmType}/wvmI/${k.wvmID}/e/${k.elementID}`;

/* ---------------------------------------------------------------------- */
/* Database, keyed by Onshape identity                                     */
/* ---------------------------------------------------------------------- */

// IDs are URL-encoded: Onshape part IDs can contain "/" (e.g. "J/D"), which
// would otherwise split the path. Express decodes them back in req.params.
function dbBomByOnshapeKeyEndpoint(key: OnshapeKey, bomID: string): string {
  return `/db/bom${onshapeKeySegment(key)}/b/${encodeURIComponent(bomID)}`;
}

function dbPartByOnshapeKeyEndpoint(key: OnshapeKey, partID: string): string {
  return `/db/part${onshapeKeySegment(key)}/p/${encodeURIComponent(partID)}`;
}

export function getBomByOnshapeKey(key: OnshapeKey, bomID: string): Promise<BomModel> {
  return requestJson<BomModel>("GET", dbBomByOnshapeKeyEndpoint(key, bomID));
}

export function getPartByOnshapeKey(key: OnshapeKey, partID: string): Promise<PartModel> {
  return requestJson<PartModel>("GET", dbPartByOnshapeKeyEndpoint(key, partID));
}

/** Parts' records by catalog number, else by Onshape key (partResolver.ts), in the same order. */
export function resolvePartRecords(items: ResolveItem[]): Promise<ResolveReply> {
  return requestJson<ResolveReply>("POST", "/db/part/resolve", { items });
}

/**
 * `published: true` (Publish BOM's saves only): the server sets the BOM's
 * publishedAt. Not in the shared BomModel; neither is the publishedAt reads return.
 */
export function upsertBomById(id: string, data: Partial<BomModel> & { published?: true }): Promise<BomModel> {
  return requestJson<BomModel>("POST", `/db/bom/id/${encodeURIComponent(id)}`, data);
}

/**
 * `stlUnits`: "mm" or "" (publish/stlUnits.ts); `onshapeID.configuration`:
 * the size of a configured part (normalizeConfiguration, "" for none). Neither
 * is in the shared PartModel.
 */
export function upsertPartById(
  id: string,
  data: Omit<Partial<PartModel>, "onshapeID"> & { stlUnits?: "mm" | ""; onshapeID?: NonNullable<PartModel["onshapeID"]> & { configuration?: string } }
): Promise<PartModel> {
  return requestJson<PartModel>("POST", `/db/part/id/${encodeURIComponent(id)}`, data);
}

/** Most IDs the server accepts in one batch lookup (MAX_BATCH_IDS on the server). */
const BATCH_IDS = 500;

/** The saved records among `ids` (missing ones are simply absent), in batches. */
async function recordsByIds<T>(endpoint: string, ids: string[]): Promise<T[]> {
  const unique = [...new Set(ids)];
  const batches: Promise<T[]>[] = [];
  for (let i = 0; i < unique.length; i += BATCH_IDS) {
    batches.push(requestJson<T[]>("POST", endpoint, { ids: unique.slice(i, i + BATCH_IDS) }));
  }
  return (await Promise.all(batches)).flat();
}

export function getBomsByIds(ids: string[]): Promise<BomModel[]> {
  return recordsByIds<BomModel>("/db/bom/ids", ids);
}

/** The server's answer: is this assembly saved under another workspace / version of its document? */
interface PublishedElsewhere {
  elsewhere: boolean;
  /** The record saved from the other workspace / version (when elsewhere). */
  bom?: BomModel;
}

/**
 * Asks the server (5.0.0+) whether this assembly was already published from
 * another workspace or version of the same Onshape document. null when the
 * server doesn't know the route (older server) or can't be asked.
 */
export async function getPublishedElsewhere(key: OnshapeKey): Promise<PublishedElsewhere | null> {
  const q = new URLSearchParams({
    documentID: key.documentID,
    elementID: key.elementID,
    wvmType: key.wvmType,
    wvmID: key.wvmID,
  });
  try {
    return await requestJson<PublishedElsewhere>("GET", `/db/bom/publishedElsewhere?${q}`);
  } catch {
    return null; // 404 on an older server, or unreachable: the panel works as before
  }
}

/** Every saved part and assembly (Publish BOM's check for catalog numbers already in use; once per publish). */
export function getAllRecords(): Promise<{ parts: PartModel[]; boms: BomModel[] }> {
  return Promise.all([requestJson<PartModel[]>("GET", "/db/part/all"), requestJson<BomModel[]>("GET", "/db/bom/all")]).then(
    ([parts, boms]) => ({ parts: parts ?? [], boms: boms ?? [] })
  );
}

export function getPartsByIds(ids: string[]): Promise<PartModel[]> {
  return recordsByIds<PartModel>("/db/part/ids", ids);
}

/** A BOM that lists a part directly (POST /db/part/usedIn). */
export interface UsedInBom {
  id: string;
  name: string;
  catalogNumber: string;
}

/** The server's most IDs per usedIn request. */
const USED_IN_BATCH = 500;

/**
 * The BOMs that list each part directly, by part record ID (sorted by name;
 * [] when none). null when the server can't say (an older server without the
 * route, or unreachable): the panel then just doesn't show it.
 */
export async function getPartsUsedIn(ids: string[]): Promise<Map<string, UsedInBom[]> | null> {
  const unique = [...new Set(ids.filter(Boolean))];
  const out = new Map<string, UsedInBom[]>();
  try {
    for (let i = 0; i < unique.length; i += USED_IN_BATCH) {
      const reply = await requestJson<Record<string, UsedInBom[]>>("POST", "/db/part/usedIn", { ids: unique.slice(i, i + USED_IN_BATCH) });
      for (const [id, boms] of Object.entries(reply ?? {})) out.set(id, Array.isArray(boms) ? boms : []);
    }
    return out;
  } catch {
    return null;
  }
}

/**
 * The suppressed parts of a Part Studio (helper parts that never go into an
 * assembly: the user's rule, 2026-12-06), shared with the whole team. Keyed by
 * document, Part Studio and part ID, so a suppression follows every workspace
 * and version. null when the server can't say (no route yet, unreachable).
 */
export async function getSuppressedParts(documentID: string, elementID: string): Promise<Set<string> | null> {
  try {
    const q = new URLSearchParams({ documentID, elementID });
    const reply = await requestJson<{ partIDs?: unknown }>("GET", `/db/suppressed?${q}`);
    return new Set(Array.isArray(reply?.partIDs) ? reply.partIDs.filter((p): p is string => typeof p === "string") : []);
  } catch {
    return null;
  }
}

/** Suppresses (or unsuppresses) one part of a Part Studio, for everyone. */
export async function setPartSuppressed(documentID: string, elementID: string, partID: string, suppressed: boolean, by?: string): Promise<void> {
  await requestJson("POST", "/db/suppressed", { documentID, elementID, partID, suppressed, ...(by ? { by } : {}) });
}

/** The opened top assembly the mirrored-copy answers belong to (`config`: its configTag, "" for none). */
export interface MirrorAssembly {
  documentID: string;
  elementID: string;
  config: string;
}

/**
 * The answers about mirrored copies of bought parts (rows/mirrorCopies.ts) in
 * this top assembly, shared with the whole team. null when the server can't
 * say (no route yet, unreachable): the panel then asks nothing.
 */
export async function getMirrorAnswers(assembly: MirrorAssembly): Promise<MirrorAnswer[] | null> {
  try {
    const q = new URLSearchParams({ documentID: assembly.documentID, elementID: assembly.elementID, config: assembly.config });
    const reply = await requestJson<{ answers?: unknown }>("GET", `/db/mirror-answers?${q}`);
    const list: unknown[] = Array.isArray(reply?.answers) ? reply.answers : [];
    return list.filter((a): a is MirrorAnswer => {
      const x = a as Partial<MirrorAnswer> | null;
      return !!x && (x.kind === "part" || x.kind === "kit") && typeof x.mirrored === "string" && typeof x.original === "string" && typeof x.same === "boolean";
    });
  } catch {
    return null;
  }
}

/** Saves one answer for everyone (`same` null removes it). */
export async function setMirrorAnswer(
  assembly: MirrorAssembly,
  answer: Pick<MirrorAnswer, "kind" | "mirrored" | "original"> & { same: boolean | null },
  by?: string
): Promise<void> {
  await requestJson("POST", "/db/mirror-answers", { ...assembly, ...answer, ...(by ? { by } : {}) });
}

/* ---------------------------------------------------------------------- */
/* Onshape, called directly with the user's browser session                */
/* (extension/panel/onshape/onshapeDirect.ts). The server never calls Onshape.       */
/* ---------------------------------------------------------------------- */

/**
 * `multiLevel`: the whole tree (for the top assembly), or just its own items.
 * `configuration`: the instance's (a sub-assembly's BOM line), none for the default.
 */
/** An element's Onshape properties (the top assembly's Part number: topPartNumberOf). */
export function getOnshapeElementMetadata(key: OnshapeKey) {
  return onshapeDirect.getElementMetadata(key);
}

export function getOnshapeBom(key: OnshapeKey, multiLevel = true, configuration?: string): Promise<OnshapeBomTable> {
  return onshapeDirect.getBom(key, multiLevel, configuration);
}

export function updateOnshapePartMetadata(
  key: OnshapeKey,
  partID: string,
  data: Record<string, unknown>
): Promise<unknown> {
  return onshapeDirect.updatePartMetadata(key, partID, data);
}

export function updateOnshapeBomMetadata(key: OnshapeKey, data: Record<string, unknown>): Promise<unknown> {
  return onshapeDirect.updateElementMetadata(key, data);
}

function getOnshapePartThumbnail(key: OnshapeKey, partID: string, configuration?: string): Promise<Blob> {
  return onshapeDirect.getPartThumbnail(key, partID, configuration);
}

function getOnshapePartStl(key: OnshapeKey, partID: string, configuration?: string): Promise<Blob> {
  return onshapeDirect.exportPartStl(key, partID, configuration);
}

function getOnshapePartParasolid(key: OnshapeKey, partID: string, configuration?: string): Promise<Blob> {
  return onshapeDirect.exportPartParasolid(key, partID, configuration);
}

/**
 * Image src for a row, shown live from Onshape:
 * - Assemblies: a rendered view of the assembly as it is now. Onshape's
 *   stored element thumbnail can be out of date (e.g. still showing a feature
 *   that was removed).
 * - Parts: a rendered view of just that part (in its configuration). Onshape
 *   stores thumbnails per Part Studio, not per part, so the thumbnail of a
 *   part in a multi-part Part Studio shows the whole studio; Standard Content
 *   parts have no stored thumbnail at all.
 */
export function getOnshapeThumbnailSrc(
  key: OnshapeKey,
  partID?: string,
  source?: { configuration?: string }
): string {
  if (partID) return onshapeDirect.shadedViewUrl(key, partID, source?.configuration);
  return onshapeDirect.assemblyShadedViewUrl(key);
}

function getOnshapeBomThumbnail(key: OnshapeKey): Promise<Blob> {
  return onshapeDirect.getElementThumbnail(key);
}

interface DriveUploadResult {
  id: string;
  name?: string;
  mimeType?: string;
  [key: string]: unknown;
}

/**
 * Uploads a file to the team's Drive. With `staging` (a publish's ID), it
 * goes into that publish's staging folder until the publish saves its
 * records (finishStaging) or is stopped (abortStaging).
 */
async function uploadFileToDrive(blob: Blob, fileName: string, staging?: string): Promise<DriveUploadResult> {
  const encodedName = encodeURIComponent(fileName);
  const encodedMime = encodeURIComponent(blob.type || "application/octet-stream");
  const stagingQuery = staging ? `?staging=${encodeURIComponent(staging)}` : "";
  const url = apiUrl(`/drive/file/name/${encodedName}/mime/${encodedMime}${stagingQuery}`);

  const response = await fetch(url, {
    method: "POST",
    headers: getBomApiHeaders(blob.type || "application/octet-stream"),
    body: blob,
  });

  if (!response.ok) {
    throw {
      message: `Drive upload failed for "${fileName}": ${response.statusText}`,
      statusCode: response.status,
    } as ApiError;
  }

  const text = await response.text();
  if (!text) {
    throw {
      message: `Drive upload returned an empty response for "${fileName}"`,
      statusCode: response.status,
    } as ApiError;
  }

  return JSON.parse(text) as DriveUploadResult;
}

type PartFileKind = "thumbnail" | "stl" | "parasolid";

interface PartFilesResult {
  /** Drive file IDs; null when not requested or when it failed. */
  avatarID: string | null;
  stlLink: string | null;
  parasolidLink: string | null;
  /** One message per requested file that could not be exported or uploaded. */
  failures: string[];
}

/**
 * Deletes a file from Google Drive (used after Publish BOM replaced it).
 * Best-effort: returns false instead of throwing, so a leftover file never
 * fails a publish.
 */
export async function deleteDriveFile(fileId: string): Promise<boolean> {
  try {
    const response = await fetch(apiUrl(`/drive/file/id/${encodeURIComponent(fileId)}`), {
      method: "DELETE",
      headers: getBomApiHeaders(""),
    });
    return response.ok;
  } catch {
    return false;
  }
}

/**
 * Exports a part's files from Onshape and uploads them to Google Drive. The
 * server puts each file in its folder by type (image / STL / Parasolid).
 * `only` limits which files are made (e.g. just the missing ones); by default
 * all three. Failures don't throw: they're listed in `failures`.
 */
export async function syncPartFilesToDrive(
  key: OnshapeKey,
  partID: string,
  partName: string,
  options: {
    configuration?: string;
    only?: PartFileKind[];
    staging?: string;
    /** Called as each file's export, then its upload, finishes (or fails): the publish bar's partial credit. */
    onStepDone?: () => void;
  } = {}
): Promise<PartFilesResult> {
  const safeName = partName.replace(/[\\/:*?"<>|]/g, "_") || partID.replace(/[\\/]/g, "_");
  const wanted = new Set<PartFileKind>(options.only ?? ["thumbnail", "stl", "parasolid"]);
  const failures: string[] = [];

  const make = async (kind: PartFileKind, label: string, get: () => Promise<Blob>, fileName: string) => {
    if (!wanted.has(kind)) return null;
    // Two steps per file; a failed one still counts both (nothing more to do for it).
    let steps = 0;
    const stepDone = () => {
      steps += 1;
      options.onStepDone?.();
    };
    try {
      const blob = await get();
      stepDone();
      const id = (await uploadFileToDrive(blob, fileName, options.staging)).id;
      stepDone();
      return id;
    } catch (err: any) {
      failures.push(`${label} of "${partName}": ${err?.message || err}`);
      while (steps < 2) stepDone();
      return null;
    }
  };

  const [avatarID, stlLink, parasolidLink] = await Promise.all([
    make("thumbnail", "Thumbnail", () => getOnshapePartThumbnail(key, partID, options.configuration), `${safeName}-thumbnail.png`),
    make("stl", "STL", () => getOnshapePartStl(key, partID, options.configuration), `${safeName}.stl`),
    make("parasolid", "Parasolid", () => getOnshapePartParasolid(key, partID, options.configuration), `${safeName}.x_t`),
  ]);

  return { avatarID, stlLink, parasolidLink, failures };
}

export async function syncBomThumbnailToDrive(key: OnshapeKey, bomName: string, staging?: string): Promise<string | null> {
  const safeName = bomName.replace(/[\\/:*?"<>|]/g, "_") || key.elementID;
  try {
    const blob = await getOnshapeBomThumbnail(key);
    const result = await uploadFileToDrive(blob, `${safeName}-thumbnail.png`, staging);
    return result.id;
  } catch {
    return null;
  }
}

/** A new publish's ID for its staging folder (the server wants a lowercase UUID). */
export function newPublishId(): string {
  return crypto.randomUUID().toLowerCase();
}

/**
 * A stopped (or failed) publish: its staging folder goes to the trash with
 * the files uploaded so far. Files a record uses are moved out instead
 * (none should be). Idempotent: an unknown ID trashes nothing.
 */
export function abortStaging(publishId: string): Promise<{ trashed: number; kept: number }> {
  return fetchFromApi(`/drive/staging/${encodeURIComponent(publishId)}`, { method: "DELETE" });
}

/**
 * After every record of the publish is saved: its staged files move to their
 * folders (same Drive IDs, so the records stay valid) and the staging folder
 * goes. Moves every staged file, so only call it once everything is saved.
 */
export function finishStaging(publishId: string): Promise<{ moved: number }> {
  return fetchFromApi(`/drive/staging/${encodeURIComponent(publishId)}/finish`, { method: "POST" });
}