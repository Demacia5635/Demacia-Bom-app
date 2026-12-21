/**
 * Work-order files and drawings (#40): Serv's routes (server/API.md, Parts).
 * - POST /db/part/files/pending { partIDs, bomID }: the parts' files waiting for a decision, in this BOM's scope;
 * - POST /db/part/files/states { states, bomID }: the user's answers (the
 *   extension's session only), refused as a whole with NOTHING_PENDING and
 *   the parts' IDs when one has nothing pending (in this BOM);
 * - POST /db/part/drawings/exports { partIDs }: the tab version each part's
 *   drawing was last exported from;
 * - POST /db/part/drawing?partID=&eid=&mv=&tabName=: an exported PDF.
 * The drawing export also needs an extension that can export (the 7.0.0
 * shell; the 6.0.0 one refuses it and drawings.ts stops for the session).
 */
import { authHeader, fetchFromApi, updatedByHeader } from "../../../../shared/util/api/ApiService";
import { apiUrl } from "../../../../src/util/backendHost";
import type { DrawingsApi, DrawingSources } from "../publish/drawings";
import type { FileStateChoices, PendingPartFiles, WoFilesApi } from "../publish/woFiles";
import { exportDrawingPdf, listDocumentElements } from "../../onshape/onshapeDirect";

/** The server takes at most this many parts per request. */
const MAX_PARTS = 500;

const postJson = <T>(endpoint: string, body: unknown) => fetchFromApi<T>(endpoint, { method: "POST", body: JSON.stringify(body) });

/** In requests of at most MAX_PARTS. */
async function inChunks<T>(ids: string[], call: (chunk: string[]) => Promise<T[]>): Promise<T[]> {
  const out: T[] = [];
  for (let i = 0; i < ids.length; i += MAX_PARTS) out.push(...(await call(ids.slice(i, i + MAX_PARTS))));
  return out;
}

/** Our headers for the requests fetchFromApi can't make (fetchFromApi keeps no refused part IDs, and sends JSON only). */
function headers(contentType: string): Record<string, string> {
  return {
    "Content-Type": contentType,
    "x-client-secret": import.meta.env.VITE_CLIENT_SECRET ?? "",
    ...authHeader(),
    ...updatedByHeader(),
  };
}

/** A refused request as an error with the server's message, status, code and (NOTHING_PENDING) part IDs. */
async function refusal(res: Response): Promise<Error & { statusCode: number; code?: string; partIDs?: string[] }> {
  const body = (await res.json().catch(() => null)) as { message?: unknown; code?: unknown; partIDs?: unknown } | null;
  const err = new Error(typeof body?.message === "string" ? body.message : `HTTP ${res.status}`) as Error & { statusCode: number; code?: string; partIDs?: string[] };
  err.statusCode = res.status;
  if (typeof body?.code === "string") err.code = body.code;
  if (Array.isArray(body?.partIDs)) err.partIDs = body.partIDs.filter((id): id is string => typeof id === "string");
  return err;
}

export const woFilesApi: WoFilesApi = {
  pendingFiles: (partIDs, bomID) => inChunks(partIDs, (chunk) => postJson<PendingPartFiles[]>("/db/part/files/pending", { partIDs: chunk, bomID })),
  async saveFileStates(choices: FileStateChoices, bomID: string) {
    // One request (at most MAX_PARTS answers: a BOM's changed parts with pending files).
    const res = await fetch(apiUrl("/db/part/files/states"), {
      method: "POST",
      headers: headers("application/json"),
      body: JSON.stringify({ states: choices, bomID }),
    });
    if (!res.ok) throw await refusal(res);
  },
};

export const drawingsApi: DrawingsApi = {
  async lastExports(partIDs) {
    const parts = await inChunks(partIDs, async (chunk) => Object.entries(await postJson<Record<string, string>>("/db/part/drawings/exports", { partIDs: chunk })));
    return Object.fromEntries(parts);
  },
  async saveDrawing(partID, pdf, { elementId, microversion, tabName }) {
    const query = new URLSearchParams({ partID, eid: elementId, mv: microversion, tabName });
    const res = await fetch(apiUrl(`/db/part/drawing?${query}`), { method: "POST", headers: headers("application/octet-stream"), body: pdf });
    if (!res.ok) throw await refusal(res);
  },
};

/** Onshape's side of the drawing export: the document's tabs and the PDF. */
export const drawingSources: DrawingSources = {
  listElements: listDocumentElements,
  exportPdf: exportDrawingPdf,
};
