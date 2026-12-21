/**
 * Work-order files and drawings (#40): the server's routes, once Serv adds
 * them (null until then, so Publish skips both). Drawings also need an
 * extension that can export them (drawings.ts): Onshape's side is wired below.
 */
import type { WoFilesApi } from "../publish/woFiles";
import type { DrawingsApi, DrawingSources } from "../publish/drawings";
import { exportDrawingPdf, listDocumentElements } from "../../onshape/onshapeDirect";
import { buildOnshapeElementURL } from "../models/onshapeKeys";

export const woFilesApi: WoFilesApi | null = null;
export const drawingsApi: DrawingsApi | null = null;

/** Onshape's side of the drawing export: the document's tabs, the PDF, the tab's link. */
export function drawingSources(server: string | null): DrawingSources {
  return {
    listElements: listDocumentElements,
    exportPdf: exportDrawingPdf,
    tabLink: (documentID, workspaceID, elementID) => buildOnshapeElementURL(server, { documentID, wvmType: "w", wvmID: workspaceID, elementID }),
  };
}
