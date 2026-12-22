/**
 * Direct Onshape REST access from the Chrome extension's side panel.
 *
 * Uses the user's own Onshape browser session (cookies) instead of API keys
 * going through our server. Verified in the step 0 spike:
 *  - extension pages with host permission for *.onshape.com send the session
 *    cookie with credentials: "include";
 *  - writes need an X-XSRF-TOKEN header copied from the XSRF-TOKEN cookie;
 *  - binary exports redirect to a regional host (e.g. cad-euw1.onshape.com),
 *    which fetch follows fine from the extension origin;
 *  - session calls don't count against the yearly API limit.
 *
 * This is the only place the app talks to Onshape; the server never does.
 */
import { configQuery } from "./configQuery";
import type { ApiError } from "../../../shared/util/api/ApiService";
import { recordOnshapeCall } from "../telemetry/telemetry";
import { recordApi } from "../../../shared/util/debug/trail";
import { BridgeRequestError, isHostedPanel } from "../../common/bridge/client";
import { pacedBridgeFetch } from "../../common/bridge/pace";
import type { OnshapeBomTable } from "../bom/load/onshapeBom";
import type { BoundingBox } from "../../../shared/util/parts/partSize";

/** Same shape as BomApi's OnshapeKey (not imported to avoid a circular import). */
interface OnshapeElementKey {
  documentID: string;
  wvmType: string;
  wvmID: string;
  elementID: string;
}

/** Error thrown for a failed Onshape call; `message` says what to do (e.g. sign in to Onshape). */
interface OnshapeApiError extends ApiError {
  source: "onshape";
  onshapeStatus: number;
}

/** The code on an OnshapeApiError for a request the Chrome shell's allow-list refused. */
const NOT_ALLOWED = "NOT_ALLOWED";

const JSON_ACCEPT = "application/json;charset=UTF-8; qs=0.09";

let onshapeServer = "https://cad.onshape.com";

/** Point calls at the Onshape server of the active tab (e.g. an enterprise subdomain). */
export function setOnshapeServer(server: string): void {
  onshapeServer = server.replace(/\/+$/, "");
}

async function getXsrfToken(): Promise<string> {
  const cookie = await chrome.cookies.get({ url: onshapeServer, name: "XSRF-TOKEN" });
  if (!cookie) {
    throw onshapeError(401, "No Onshape session found. Sign in to Onshape in this browser.");
  }
  return decodeURIComponent(cookie.value);
}

function onshapeError(status: number, detail: string): OnshapeApiError {
  const hint =
    status === 401 || status === 403
      ? " Make sure you are signed in to Onshape in this browser and can access this document."
      : status === 429
        ? " Onshape is rate-limiting requests; try again in a moment."
        : "";
  return {
    source: "onshape",
    onshapeStatus: status,
    statusCode: status,
    message: `Onshape request failed (${status}): ${detail}.${hint}`,
  };
}

async function readErrorDetail(res: Response): Promise<string> {
  try {
    const text = await res.text();
    try {
      return JSON.parse(text).message || res.statusText || "error";
    } catch {
      return text.slice(0, 200) || res.statusText || "error";
    }
  } catch {
    return res.statusText || "error";
  }
}

/**
 * Low-level request to `${server}/api${path}` with the user's session.
 * POST/DELETE automatically carry the XSRF header.
 */
async function onshapeFetch(
  path: string,
  init: { method?: "GET" | "POST" | "DELETE"; body?: unknown; accept?: string } = {}
): Promise<Response> {
  // For an unexpected error's Details (shared/util/debug/trail.ts): its shape
  // only ("GET onshape/d/:id/w/:id/e/:id/bom · 200 · 84 ms"), never a query or a name.
  const started = Date.now();
  const step = (status: number) => recordApi(init.method ?? "GET", `onshape${path}`, status, Date.now() - started);
  try {
    const res = await onshapeFetchOnce(path, init);
    step(res.status);
    return res;
  } catch (err) {
    step(typeof (err as OnshapeApiError)?.onshapeStatus === "number" ? (err as OnshapeApiError).onshapeStatus : 0);
    throw err;
  }
}

async function onshapeFetchOnce(
  path: string,
  init: { method?: "GET" | "POST" | "DELETE"; body?: unknown; accept?: string }
): Promise<Response> {
  const method = init.method ?? "GET";
  // The hosted panel (website, inside the Chrome shell) goes through the shell,
  // which holds the Onshape session and the allow-list.
  if (isHostedPanel()) return hostedOnshapeFetch(path, method, init);
  const headers: Record<string, string> = { Accept: init.accept ?? JSON_ACCEPT };
  if (method !== "GET") {
    headers["X-XSRF-TOKEN"] = await getXsrfToken();
  }
  if (init.body !== undefined) {
    headers["Content-Type"] = "application/json;charset=UTF-8";
  }

  let res: Response;
  try {
    res = await fetch(`${onshapeServer}/api${path}`, {
      method,
      credentials: "include",
      headers,
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
  } catch (err) {
    recordOnshapeCall(method, path, false);
    throw {
      source: "onshape",
      onshapeStatus: 0,
      message: `Could not reach Onshape: ${(err as Error)?.message || err}`,
    } satisfies OnshapeApiError;
  }

  // Counted for the Onshape footprint page (/tele).
  recordOnshapeCall(method, path, res.ok);
  if (!res.ok) {
    throw onshapeError(res.status, await readErrorDetail(res));
  }
  return res;
}

/** onshapeFetch for the hosted panel: the same results and errors, through the shell. */
async function hostedOnshapeFetch(
  path: string,
  method: "GET" | "POST" | "DELETE",
  init: { body?: unknown; accept?: string }
): Promise<Response> {
  let res: Response;
  try {
    if (method === "DELETE") throw new BridgeRequestError("NOT_ALLOWED", "The extension doesn't delete anything in Onshape");
    res = await pacedBridgeFetch("onshape", `/api${path}`, {
      method,
      body: init.body,
      binary: init.accept !== undefined && init.accept !== JSON_ACCEPT,
    });
  } catch (err) {
    recordOnshapeCall(method, path, false);
    const e = err as BridgeRequestError;
    if (e?.code === "NO_SESSION") throw onshapeError(401, "No Onshape session found. Sign in to Onshape in this browser.");
    if (e?.code === "RATE_LIMITED") throw onshapeError(429, e.message);
    if (e?.code === "NETWORK" || e?.code === "TIMEOUT") {
      throw { source: "onshape", onshapeStatus: 0, message: `Could not reach Onshape: ${e.message}` } satisfies OnshapeApiError;
    }
    throw {
      source: "onshape",
      onshapeStatus: 0,
      // NOT_ALLOWED: outside the shell's allow-list (a panel bug, not the network): said so in Publish and in /tele.
      ...(e?.code === "NOT_ALLOWED" ? { code: NOT_ALLOWED } : {}),
      message: `The extension refused this Onshape request (${e?.code ?? "error"}): ${e?.message ?? err}`,
    } satisfies OnshapeApiError;
  }
  recordOnshapeCall(method, path, res.ok);
  if (!res.ok) throw onshapeError(res.status, await readErrorDetail(res));
  return res;
}

export async function onshapeJson<T>(
  path: string,
  init: { method?: "GET" | "POST" | "DELETE"; body?: unknown } = {}
): Promise<T> {
  const res = await onshapeFetch(path, init);
  const text = await res.text();
  return (text ? JSON.parse(text) : null) as T;
}

async function onshapeBlob(path: string, mimeType: string): Promise<Blob> {
  const res = await onshapeFetch(path, { accept: "*/*" });
  const buf = await res.arrayBuffer();
  return new Blob([buf], { type: mimeType });
}

const seg = (k: OnshapeElementKey) => `d/${k.documentID}/${k.wvmType}/${k.wvmID}/e/${k.elementID}`;
const pid = (partID: string) => encodeURIComponent(partID);

/* ---------------------------------------------------------------------- */
/* BOM + metadata                                                          */
/* ---------------------------------------------------------------------- */

/**
 * Indented BOM. Uses the UNVERSIONED endpoint: its `bomTable` has the `items`
 * shape onshapeBom.ts parses (the /api/v9 endpoint returns a different
 * `rows` + `headerIdToValue` shape). `multiLevel` also lists everything
 * inside the sub-assemblies (the whole tree); without it, only the
 * assembly's own items. The table's `id` is the same either way.
 * `configuration`: the one an instance of it uses (a sub-assembly's BOM
 * line), so its items are that configuration's; none for the default.
 */
export async function getBom(key: OnshapeElementKey, multiLevel = true, configuration?: string): Promise<OnshapeBomTable> {
  const res = await onshapeJson<{ bomTable: OnshapeBomTable }>(
    `/assemblies/${seg(key)}/bom?multiLevel=${multiLevel}&indented=true${configQuery(configuration, "&")}`
  );
  return res.bomTable;
}

/** App field name -> Onshape standard part property id (copied from the server). Not the engineer: never written to Onshape. */
const PART_PROPERTY_ID_MAP: Record<string, string> = {
  name: "57f3fb8efa3416c06701d60d",
  catalogNumber: "57f3fb8efa3416c06701d60f",
  description: "57f3fb8efa3416c06701d60e",
  material: "57f3fb8efa3416c06701d615",
  price: "6617a03ef812b159a51a8786",
  comments: "66154a7f56997c7041994212",
  vendor: "57f3fb8efa3416c06701d612",
};

interface MetadataProperty {
  propertyId: string;
  name?: string;
  value?: unknown;
  editable?: boolean;
}

export function getElementMetadata(key: OnshapeElementKey) {
  return onshapeJson<{ properties: MetadataProperty[] }>(`/metadata/${seg(key)}`);
}

/** Same mapping rules as the server: known fields only, `material` is never written. */
export async function updatePartMetadata(
  key: OnshapeElementKey,
  partID: string,
  data: Record<string, unknown>
): Promise<unknown> {
  const properties = Object.entries(data)
    .filter(([field]) => field !== "material" && PART_PROPERTY_ID_MAP[field])
    .map(([field, value]) => ({ propertyId: PART_PROPERTY_ID_MAP[field], value }));

  if (properties.length === 0) {
    throw new Error(
      `None of the provided fields have a known Onshape propertyId mapping: ${Object.keys(data).join(", ")}.`
    );
  }

  return onshapeJson(`/metadata/${seg(key)}/p/${pid(partID)}`, {
    method: "POST",
    body: { jsonType: "metadata-part", partId: partID, properties },
  });
}

/** Same rule as the server: match each field to a property by name, case-insensitively. */
export async function updateElementMetadata(
  key: OnshapeElementKey,
  data: Record<string, unknown>
): Promise<unknown> {
  const current = await getElementMetadata(key);
  const properties = Object.entries(data)
    .map(([name, value]) => {
      const match = current.properties.find((p) => p.name?.toLowerCase() === name.toLowerCase());
      return match ? { propertyId: match.propertyId, value } : null;
    })
    .filter((p): p is { propertyId: string; value: unknown } => p !== null);

  if (properties.length === 0) {
    throw new Error("None of the provided property names matched this assembly's metadata properties");
  }

  return onshapeJson(`/metadata/${seg(key)}`, { method: "POST", body: { properties } });
}

/**
 * Change marker (microversion) of every tab (Part Studio, Assembly...) in a
 * document workspace, by element ID. One request per document. A tab's marker
 * changes whenever its model changes; versions and microversions never change.
 */
export async function getElementMicroversions(documentID: string, workspaceID: string): Promise<Map<string, string>> {
  const elements = await onshapeJson<{ id: string; microversionId?: string }[]>(
    `/v9/documents/d/${documentID}/w/${workspaceID}/elements`
  );
  return new Map((elements ?? []).filter((e) => e.microversionId).map((e) => [e.id, e.microversionId as string]));
}

/** Every tab of a document workspace: its ID, name, type ("DRAWING"...) and change marker. One request per document. */
export async function listDocumentElements(
  documentID: string,
  workspaceID: string
): Promise<{ id: string; name: string; elementType?: string; microversionId?: string }[]> {
  return (await onshapeJson<{ id: string; name: string; elementType?: string; microversionId?: string }[]>(`/v9/documents/d/${documentID}/w/${workspaceID}/elements`)) ?? [];
}

/** How long a drawing's PDF translation may take, and how often it's checked. */
const TRANSLATION_TIMEOUT_MS = 120_000;
const TRANSLATION_POLL_MS = 1500;

/**
 * A Drawing tab as one PDF, all sheets (#40), through Onshape's translation
 * API: start it with storeInDocument false (the result is external data,
 * not a new tab in the team's document), wait until it's DONE, download it.
 * NOT YET CHECKED LIVE (docs only, 2026-12-21): the "PDF" format name and that
 * no tab is made. The frozen 6.0.0 shell refuses these calls (NOT_ALLOWED);
 * drawings.ts turns that into "this extension can't export drawings yet".
 */
export async function exportDrawingPdf(documentID: string, workspaceID: string, elementID: string): Promise<Blob> {
  type Translation = { id: string; requestState?: string; failureReason?: string; resultExternalDataIds?: string[] };
  let t = await onshapeJson<Translation>(`/drawings/d/${documentID}/w/${workspaceID}/e/${elementID}/translations`, {
    method: "POST",
    body: { formatName: "PDF", storeInDocument: false },
  });
  const started = Date.now();
  while (t?.requestState === "ACTIVE") {
    if (Date.now() - started > TRANSLATION_TIMEOUT_MS) throw new Error("Onshape took too long to make the PDF");
    await new Promise((r) => setTimeout(r, TRANSLATION_POLL_MS));
    t = await onshapeJson<Translation>(`/translations/${t.id}`);
  }
  if (t?.requestState !== "DONE") throw new Error(t?.failureReason || "Onshape couldn't make the PDF");
  const fileId = t.resultExternalDataIds?.[0];
  if (!fileId) throw new Error("Onshape made no PDF");
  return onshapeBlob(`/documents/d/${documentID}/externaldata/${fileId}`, "application/pdf");
}

/**
 * The document's current microversion in a workspace: what `/m/{id}` paths
 * take (a tab's own microversionId above isn't one). Reading at it gives the
 * same answer every time, even while Onshape is still regenerating.
 */
export async function getCurrentMicroversion(documentID: string, workspaceID: string): Promise<string> {
  const reply = await onshapeJson<{ microversion?: string }>(`/v9/documents/d/${documentID}/w/${workspaceID}/currentmicroversion`);
  if (!reply?.microversion) throw new Error("Onshape didn't return the document's microversion.");
  return reply.microversion;
}

/* ---------------------------------------------------------------------- */
/* Binary files                                                            */
/* ---------------------------------------------------------------------- */

/**
 * Rendered isometric view of one part in a specific configuration. Used for
 * Standard Content (bolts, nuts...): their configured parts have no stored
 * thumbnail (the thumbnails endpoint returns 404). Responds with JSON
 * `{ images: [base64Png] }`, which AuthenticatedImage understands.
 */
export function shadedViewUrl(key: OnshapeElementKey, partID: string, configuration?: string, px = 120): string {
  const q = new URLSearchParams({
    outputHeight: String(px),
    outputWidth: String(px),
    pixelSize: "0",
    viewMatrix: "isometric",
  });
  if (configuration) q.set("configuration", configuration);
  return `${onshapeServer}/api/v9/parts/${seg(key)}/partid/${pid(partID)}/shadedviews?${q}`;
}

/**
 * Rendered isometric view of an assembly as it is now. Used instead of the
 * stored element thumbnail, which Onshape refreshes on its own schedule and
 * can show an older state of the model. Responds with JSON
 * `{ images: [base64Png] }`, which AuthenticatedImage understands.
 */
export function assemblyShadedViewUrl(key: OnshapeElementKey, px = 120): string {
  const q = new URLSearchParams({
    outputHeight: String(px),
    outputWidth: String(px),
    pixelSize: "0",
    viewMatrix: "isometric",
  });
  return `${onshapeServer}/api/v9/assemblies/${seg(key)}/shadedviews?${q}`;
}

/** PNG of an assembly as it is now (rendered, not the stored thumbnail), for saving to Drive. */
export function getElementThumbnail(key: OnshapeElementKey, px = 300): Promise<Blob> {
  return renderedPng(assemblyShadedViewUrl(key, px), "assembly");
}

/** Fetches a shaded-view URL and returns its first image as a PNG blob. */
async function renderedPng(url: string, what: string): Promise<Blob> {
  const res = await onshapeFetch(url.slice(`${onshapeServer}/api`.length));
  const json = (await res.json()) as { images?: string[] };
  const base64 = json.images?.[0];
  if (!base64) throw onshapeError(404, `Onshape returned no rendered image for this ${what}`);
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: "image/png" });
}

/**
 * PNG of just this part, for saving to Drive on publish. A rendered view, not
 * the stored thumbnail: Onshape stores thumbnails per Part Studio, so a part
 * in a multi-part Part Studio would get a picture of the whole studio.
 */
export async function getPartThumbnail(
  key: OnshapeElementKey,
  partID: string,
  configuration?: string,
  px = 300
): Promise<Blob> {
  return renderedPng(shadedViewUrl(key, partID, configuration, px), "part");
}

/** Bounding box of one part (in metres) in the configuration used in the assembly. */
export function getPartBoundingBox(key: OnshapeElementKey, partID: string, configuration?: string): Promise<BoundingBox> {
  return onshapeJson<BoundingBox>(`/parts/${seg(key)}/partid/${pid(partID)}/boundingboxes${configQuery(configuration, "?")}`);
}

/** One part of a Part Studio, as Onshape's parts list gives it (only what the panel reads). */
export interface PartStudioPart {
  partId: string;
  name?: string;
  partNumber?: string;
  description?: string;
  material?: { displayName?: string; id?: string } | string | null;
  vendor?: string;
  /** Custom properties by property ID (price, comments...). */
  customProperties?: Record<string, unknown>;
  bodyType?: string;
  isHidden?: boolean;
}

/** The parts of a Part Studio, in Onshape's order, in a configuration. */
export function getPartStudioParts(key: OnshapeElementKey, configuration?: string): Promise<PartStudioPart[]> {
  return onshapeJson<PartStudioPart[]>(`/parts/${seg(key)}${configQuery(configuration, "?")}`);
}

/**
 * Each part's mass in kilograms (as the database keeps it), from Onshape's
 * mass properties (by part ID). A part Onshape has no mass for (no material) is 0.
 */
export async function getPartMassesKg(key: OnshapeElementKey, partIDs: string[], configuration?: string): Promise<Map<string, number>> {
  const query = [...partIDs.map((id) => `partId=${pid(id)}`), "massAsGroup=false"].join("&");
  const res = await onshapeJson<{ bodies?: Record<string, { mass?: number[]; hasMass?: boolean }> }>(
    `/partstudios/${seg(key)}/massproperties?${query}${configQuery(configuration, "&")}`
  );
  const masses = new Map<string, number>();
  for (const id of partIDs) {
    const body = res?.bodies?.[id];
    const kg = body?.hasMass === false ? 0 : Number(body?.mass?.[0]);
    masses.set(id, Number.isFinite(kg) ? kg : 0);
  }
  return masses;
}


/**
 * Binary STL in millimetres (the team's printers and CAM read STL as mm; it
 * has no units of its own). Onshape's default is inch; before 2026-12-22 the
 * panel asked for meter, 1000 times too small (stlUnits.ts re-exports those).
 */
export function exportPartStl(key: OnshapeElementKey, partID: string, configuration?: string): Promise<Blob> {
  return onshapeBlob(
    `/parts/${seg(key)}/partid/${pid(partID)}/stl?units=millimeter&mode=binary${configQuery(configuration, "&")}`,
    "model/stl"
  );
}

export function exportPartParasolid(key: OnshapeElementKey, partID: string, configuration?: string): Promise<Blob> {
  return onshapeBlob(
    `/parts/${seg(key)}/partid/${pid(partID)}/parasolid${configQuery(configuration, "?")}`,
    "application/x-parasolid"
  );
}
