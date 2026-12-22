/**
 * The drawing-preview renderer as it runs on the server: the child process
 * bundled like build:server does, with its real limits (160 MB heap, the
 * timeout and SIGKILL). Hostile PDFs end as "no preview", never a crash.
 */
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { bundledChild, isPreviewPng, probeChild, renderPdfPreview, type ChildScript } from "../../../../server/services/productionFiles/preview/previewRender";
import { brokenPdf, drawingPdf, escapedNamePdf, hiddenObjectPdf, filterChainPdf, hugePagePdf, javascriptPdf, objectStreamBombPdf, zipBombPdf } from "../../helpers/pdfFixtures";

vi.setConfig({ hookTimeout: 120_000, testTimeout: 60_000 });

const root = join(dirname(fileURLToPath(import.meta.url)), "../../../..");
let child: ChildScript;

beforeAll(async () => {
    // Inside the repo, so the child's packages resolve from its node_modules (as dist-server's do).
    const out = join(root, "node_modules/.cache/preview-test/previewChild.mjs");
    mkdirSync(dirname(out), { recursive: true });
    await build({
        entryPoints: [join(root, "server/services/productionFiles/preview/previewChild.ts")],
        outfile: out, bundle: true, packages: "external", platform: "node", format: "esm", target: "node20", logLevel: "warning",
    });
    child = bundledChild(out);
});

const render = (pdf: Buffer, timeoutMs?: number) => renderPdfPreview(pdf, { script: child, ...(timeoutMs ? { timeoutMs } : {}) });
/** A render expected to succeed: more time than production's 12 s, since the whole test suite shares the CPU. */
const renderOk = (pdf: Buffer) => render(pdf, 60_000);

describe("drawing preview renderer (child process, production limits)", () => {
    it("draws the first page as a PNG, long side 1600 px", async () => {
        const r = await renderOk(drawingPdf({ lines: 2000 }));
        expect(r).toMatchObject({ ok: true });
        if (!r.ok) return;
        expect(isPreviewPng(r.png)).toBe(true);
        expect(r.png.readUInt32BE(16)).toBe(1600);
        expect(r.png.readUInt32BE(20)).toBe(Math.ceil(595 * (1600 / 842)));
    });
    it("embedded JavaScript never runs: the page is drawn and nothing else happens", async () => {
        const r = await renderOk(javascriptPdf());
        expect(r).toMatchObject({ ok: true });
    });
    it("a huge page: refused, no preview", async () => {
        expect(await render(hugePagePdf())).toEqual({ ok: false, reason: "page too big" });
    });
    it("zip bombs (a content stream, an object stream) and a filter chain: refused by the scan, quickly", async () => {
        const started = Date.now();
        expect(await render(zipBombPdf(200))).toMatchObject({ ok: false, reason: expect.stringMatching(/^scan: .*too far/) });
        expect(await render(objectStreamBombPdf(80))).toMatchObject({ ok: false, reason: expect.stringMatching(/^scan: .*too far/) });
        expect(await render(filterChainPdf())).toMatchObject({ ok: false, reason: "scan: a stream filter that isn't allowed" });
        expect(Date.now() - started).toBeLessThan(30_000);
    });
    it("(security review a) an escaped /Filter name hiding a bomb: the scan refuses it, nothing is drawn", async () => {
        const started = Date.now();
        expect(await render(escapedNamePdf())).toEqual({ ok: false, reason: "scan: an escaped name in a stream dictionary" });
        expect(Date.now() - started).toBeLessThan(5_000);
    });
    it("(security review e) an object hidden in a stream's data: refused by the scan, nothing is drawn", async () => {
        const started = Date.now();
        for (const outer of ["raw", "stored"] as const) {
            expect(await render(hiddenObjectPdf(outer))).toEqual({ ok: false, reason: "scan: a stream keyword inside a stream's data" });
        }
        expect(Date.now() - started).toBeLessThan(10_000);
    });
    it("a broken PDF: no preview, and the reason is the error's type only (pdfjs messages can quote the PDF)", async () => {
        const r = await render(brokenPdf());
        expect(r).toEqual({ ok: false, reason: expect.stringMatching(/^pdfjs: [A-Za-z]+$/) });
    });
    it("a render over the time limit is killed (SIGKILL), and the next one still runs", async () => {
        expect(await render(drawingPdf({ lines: 20000 }), 50)).toEqual({ ok: false, reason: "timed out" });
        expect((await renderOk(javascriptPdf())).ok).toBe(true);
    });
    it("a renderer that can't start settles too", async () => {
        const r = await renderPdfPreview(drawingPdf(), { script: { ...child, path: join(root, "node_modules/.cache/preview-test/missing.mjs") } });
        expect(r.ok).toBe(false);
    });
});

describe("the renderer runs under Node's permission model", () => {
    it("can't read the server's environment or the repo, nor start a process; drawings still render", async () => {
        const probe = await probeChild(child, [`/proc/${process.pid}/environ`, join(root, "package.json"), join(root, "server/.env.example")]);
        expect(probe).toEqual({ files: ["ERR_ACCESS_DENIED", "ERR_ACCESS_DENIED", "ERR_ACCESS_DENIED"], spawn: "ERR_ACCESS_DENIED" });
        expect((await renderOk(drawingPdf())).ok).toBe(true);
    });
});
