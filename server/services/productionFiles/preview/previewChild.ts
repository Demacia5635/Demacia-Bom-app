/**
 * The drawing-preview renderer, run as its own process (previewRender.ts
 * starts it; build:server bundles it as dist-server/previewChild.js). It gets
 * one PDF over IPC, checks its streams (pdfScan.ts), draws the first page on
 * a white canvas and answers with a PNG it encoded itself, then exits. No
 * network, no env secrets (the parent gives it only PATH), no scripting.
 *
 * Refused (no preview): more than MAX_PAGES pages, a first page bigger than
 * PDF's own 200-inch limit, or anything pdfjs can't draw.
 */
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { createCanvas } from "@napi-rs/canvas";
import { scanPdf } from "./pdfScan";

/** Long side of the preview, in pixels (security review: at most 2000). */
export const PREVIEW_MAX_SIDE = 1600;
const MAX_PAGES = 200;
/** PDF's own largest page side (200 inches), in points. */
const MAX_PAGE_PT = 14_400;
const MAX_IMAGE_PIXELS = 16 * 1024 * 1024;
/** pdfjs's own cap on any canvas it makes while drawing (patterns, masks). */
const MAX_CANVAS_BYTES = 64 * 1024 * 1024;

type Reply = { ok: true; png: Uint8Array } | { ok: false; reason: string };

/** An error as its type only (e.g. "InvalidPDFException"): pdfjs messages can quote the PDF's text, so they're never passed on. */
const kindOf = (err: unknown) => {
    const name = String((err as { name?: unknown })?.name ?? "");
    return `pdfjs: ${/^[A-Za-z]{1,60}$/.test(name) ? name : "Error"}`;
};

async function render(pdf: Uint8Array): Promise<Reply> {
    const scan = scanPdf(Buffer.from(pdf.buffer, pdf.byteOffset, pdf.byteLength));
    if (!scan.ok) return { ok: false, reason: `scan: ${scan.reason}` };
    const require = createRequire(import.meta.url);
    const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
    const folder = (name: string) => pathToFileURL(require.resolve("pdfjs-dist/package.json").replace(/package\.json$/, `${name}/`)).href;
    const task = pdfjs.getDocument({
        // pdfjs 6 never evaluates code (isEvalSupported is gone); scripting isn't loaded at all.
        data: pdf,
        enableXfa: false,
        disableFontFace: true,
        useSystemFonts: false,
        standardFontDataUrl: folder("standard_fonts"),
        wasmUrl: folder("wasm"),
        disableAutoFetch: true,
        disableStream: true,
        disableRange: true,
        maxImageSize: MAX_IMAGE_PIXELS,
        canvasMaxAreaInBytes: MAX_CANVAS_BYTES,
        isOffscreenCanvasSupported: false,
        isImageDecoderSupported: false,
        verbosity: 0,
    });
    try {
        const doc = await task.promise;
        if (doc.numPages > MAX_PAGES) return { ok: false, reason: `too many pages (${doc.numPages})` };
        const page = await doc.getPage(1);
        const size = page.getViewport({ scale: 1 });
        if (!(size.width > 0 && size.height > 0) || size.width > MAX_PAGE_PT || size.height > MAX_PAGE_PT) {
            return { ok: false, reason: "page too big" };
        }
        const viewport = page.getViewport({ scale: PREVIEW_MAX_SIDE / Math.max(size.width, size.height) });
        const canvas = createCanvas(Math.max(1, Math.ceil(viewport.width)), Math.max(1, Math.ceil(viewport.height)));
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvas: canvas as never, canvasContext: ctx as never, viewport }).promise;
        return { ok: true, png: new Uint8Array(await canvas.encode("png")) };
    } finally {
        await task.destroy().catch(() => undefined);
    }
}

/** Tests only (previewRender.ts probeChild): each file read's and a process start's error code; nothing else is sent back. */
async function probe(files: unknown): Promise<{ files: (string | null)[]; spawn: string | null }> {
    const { readFileSync } = await import("node:fs");
    const { spawnSync } = await import("node:child_process");
    const codeOf = (run: () => unknown) => {
        try {
            run();
            return null;
        } catch (err) {
            return String((err as { code?: unknown })?.code ?? "error");
        }
    };
    const list = Array.isArray(files) ? files.filter((f): f is string => typeof f === "string").slice(0, 10) : [];
    return {
        files: list.map((file) => codeOf(() => readFileSync(file))),
        spawn: codeOf(() => {
            const r = spawnSync(process.execPath, ["-v"]);
            if (r.error) throw r.error;
        }),
    };
}

process.once("message", (message: unknown) => {
    const pdf = (message as { pdf?: unknown })?.pdf;
    const answer = (reply: Reply) => process.send?.(reply, () => process.exit(0));
    const probing = (message as { probe?: { files?: unknown } })?.probe;
    if (probing) {
        probe(probing.files).then((result) => process.send?.({ probe: result }, () => process.exit(0)), () => process.exit(1));
        return;
    }
    if (!(pdf instanceof Uint8Array)) {
        answer({ ok: false, reason: "no PDF given" });
        return;
    }
    render(pdf).then(answer, (err) => answer({ ok: false, reason: kindOf(err) }));
});
