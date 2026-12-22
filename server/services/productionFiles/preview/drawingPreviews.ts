/**
 * Drawing previews (#40, the user's request; security review): when a
 * drawing PDF is saved, its first page becomes a small PNG the website shows
 * like a picture (the site never opens a PDF in the page).
 *
 * - Rendered after the upload's reply, one at a time (previewRender.ts), one
 *   try per drawing; a failure just means no preview, logged with the
 *   drawing id and a short reason only (pdfjs errors can quote content).
 * - Stored as its own ProductionFile: kind "preview", previewOf = the
 *   drawing's _id, both set here only (never from a request). It sits next to
 *   its drawing in the Drawings tree, named and moved with it by syncDrive
 *   (productionFiles.ts), and trashed only together with it.
 * - Never counted, listed or decided on its own: the drawing's publicFile
 *   carries previewId, and it's served by the content route only while its
 *   drawing is there.
 */
import { randomUUID } from "node:crypto";
import ProductionFile from "../../../models/ProductionFile";
import { drive } from "../../drive/driveClient";
import { driveNameOf, productionConfigured, queueDriveSync } from "../productionFiles";
import { isPreviewPng, renderPdfPreview, type RenderResult } from "./previewRender";

type Rec = Record<string, any>;

/** Drawings waiting for a preview; more are skipped (the admin backfill can add them later). */
export const MAX_WAITING_PREVIEWS = 20;

const waiting: string[] = [];
let running = false;
let renderer: (pdf: Buffer) => Promise<RenderResult> = (pdf) => renderPdfPreview(pdf);

/** For tests: replace the renderer (null: the real child process again), and forget the queue. */
export function setPreviewRendererForTests(fn: ((pdf: Buffer) => Promise<RenderResult>) | null): void {
    renderer = fn ?? ((pdf) => renderPdfPreview(pdf));
    waiting.length = 0;
}

/** Resolves when the queue is empty (tests). */
export async function previewsSettled(): Promise<void> {
    while (running || waiting.length) await new Promise((r) => setTimeout(r, 10));
}

const logFailure = (drawingId: string, reason: string) =>
    console.warn(`[drawing preview] none for ${drawingId}: ${reason.replace(/[\r\n]+/g, " ").slice(0, 200)}`);

/** Queues a drawing's preview; false when the queue is full (or Drawings isn't set up). */
export function queuePreview(drawingId: string): boolean {
    if (!productionConfigured("drawing")) return false;
    if (waiting.includes(drawingId)) return true;
    if (waiting.length >= MAX_WAITING_PREVIEWS) return false;
    waiting.push(drawingId);
    void runQueue();
    return true;
}

async function runQueue(): Promise<void> {
    if (running) return;
    running = true;
    try {
        for (let id = waiting.shift(); id; id = waiting.shift()) {
            try {
                await makePreview(id);
            } catch (err) {
                logFailure(id, String((err as Error)?.message ?? err));
            }
        }
    } finally {
        running = false;
    }
}

/** A drawing's preview that's still there (not trashed), or null. */
export async function previewOf(drawingId: string): Promise<Rec | null> {
    return ProductionFile.findOne({ kind: "preview", previewOf: drawingId, trashedAt: { $exists: false } }).lean<Rec>();
}

/** Renders and stores one drawing's preview; nothing when it has one, or it's gone or trashed. */
async function makePreview(drawingId: string): Promise<void> {
    const drawing = await ProductionFile.findOne({ _id: drawingId, kind: "drawing", trashedAt: { $exists: false } }).lean<Rec>();
    if (!drawing || (await previewOf(drawingId))) return;
    const started = Date.now();
    const { data } = await drive.getFileContent(drawing.driveFileId);
    const renderStarted = Date.now();
    const result = await renderer(data);
    const renderMs = Date.now() - renderStarted;
    if (!result.ok) return logFailure(drawingId, result.reason);
    // Checked again here, whoever rendered it: a PNG, at most MAX_PREVIEW_BYTES.
    if (!isPreviewPng(result.png)) return logFailure(drawingId, "not an accepted PNG");
    const record: Rec = {
        _id: randomUUID(),
        kind: "preview",
        previewOf: drawing._id,
        partID: drawing.partID,
        label: "",
        mimeType: "image/png",
        ext: "png",
        size: result.png.length,
        seq: drawing.seq,
        catalogNumber: drawing.catalogNumber ?? "",
        ...(Number.isInteger(drawing.revision) ? { revision: drawing.revision } : {}),
        state: drawing.state,
        uploadedBy: "server",
    };
    const driveName = driveNameOf(record, record.state);
    const uploaded = await drive.uploadFile({ buffer: result.png, fileName: driveName, mimeType: "image/png", folderId: drawing.folderId });
    try {
        await ProductionFile.create({ ...record, driveFileId: uploaded.id, folderId: drawing.folderId, driveName });
    } catch (err) {
        await drive.trashNow(uploaded.id).catch(() => undefined);
        throw err;
    }
    // The drawing id, times (all of it, and the render the 12 s limit counts) and size only: no file, part or catalog names in the log.
    console.log(`[drawing preview] made for ${drawingId} in ${Date.now() - started} ms (render ${renderMs} ms, ${result.png.length} B)`);
    // The drawing's sync brings its preview along with the drawing's state now (into the archive when Old, renamed).
    await queueDriveSync(drawing._id);
}

/** Admin backfill: queues every current, pending or old drawing that has no preview. Counts only. */
export async function queueMissingPreviews(): Promise<{ drawings: number; withPreview: number; queued: number; skipped: number }> {
    const drawings = await ProductionFile.find({ kind: "drawing", state: { $in: ["current", "pending", "old"] }, trashedAt: { $exists: false } }, { _id: 1 }).lean<Rec[]>();
    const ids = drawings.map((d) => d._id as string);
    const have = new Set((ids.length
        ? await ProductionFile.find({ kind: "preview", previewOf: { $in: ids }, trashedAt: { $exists: false } }, { previewOf: 1 }).lean<Rec[]>()
        : []).map((p) => p.previewOf));
    let queued = 0;
    let skipped = 0;
    for (const id of ids) {
        if (have.has(id)) continue;
        if (queuePreview(id)) queued++;
        else skipped++;
    }
    return { drawings: ids.length, withPreview: have.size, queued, skipped };
}
