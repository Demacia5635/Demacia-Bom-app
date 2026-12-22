/**
 * The drawing-preview pre-scan (pdfScan.ts): every stream checked before
 * pdfjs sees the PDF, failing closed (security review).
 */
import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { MAX_TOTAL_BYTES, scanPdf } from "../../../../server/services/productionFiles/preview/pdfScan";
import {
    brokenPdf, buildPdf, drawingPdf, encryptedPdf, externalStreamPdf, filterChainPdf, hugePagePdf, incrementalPdf, inlineLzwPdf,
    javascriptPdf, objectStreamBombPdf, oddParmsPdf, zipBombPdf,
} from "../../helpers/pdfFixtures";

const reasonOf = (pdf: Buffer) => {
    const r = scanPdf(pdf);
    return r.ok ? "ok" : r.reason;
};

describe("pdfScan: ordinary drawings pass", () => {
    it("a Flate-compressed drawing, its inflated size counted", () => {
        const r = scanPdf(drawingPdf({ lines: 500 }));
        expect(r).toMatchObject({ ok: true, streams: 1 });
        expect(r.ok && r.inflatedBytes).toBeGreaterThan(10_000);
    });
    it("an incremental update: the streams of every section are checked", () => {
        expect(scanPdf(incrementalPdf())).toMatchObject({ ok: true, streams: 2 });
    });
    it("document JavaScript and a huge page aren't the scan's business (the renderer handles them)", () => {
        expect(scanPdf(javascriptPdf()).ok).toBe(true);
        expect(scanPdf(hugePagePdf()).ok).toBe(true);
    });
});

describe("pdfScan: refused (no preview)", () => {
    it("a zip bomb: inflated with zlib's output cap, never in full", () => {
        expect(reasonOf(zipBombPdf(100))).toBe("a stream inflates too far");
    });
    it("a compressed object stream holding a bomb counts toward the total", () => {
        expect(reasonOf(objectStreamBombPdf(80))).toMatch(/inflates? too far/);
    });
    it("a bomb added by an incremental update", () => {
        expect(reasonOf(incrementalPdf(true))).toMatch(/inflates? too far/);
    });
    it("streams that add up past the total, each under the per-stream cap", () => {
        const each = Buffer.alloc((MAX_TOTAL_BYTES / 2) + 1024 * 1024, 0x20);
        const pdf = buildPdf(["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [] /Count 0 >>",
            { dict: "/Filter /FlateDecode", data: deflateSync(each) }, { dict: "/Filter /FlateDecode", data: deflateSync(each) }]);
        expect(reasonOf(pdf)).toMatch(/too far/);
    });
    it("a filter chain it can't vouch for (Flate then LZW)", () => {
        expect(reasonOf(filterChainPdf())).toBe("a stream filter that isn't allowed");
    });
    it("DecodeParms it doesn't handle", () => {
        expect(reasonOf(oddParmsPdf())).toBe("DecodeParms that aren't allowed");
    });
    it("a stream whose data is in another file", () => {
        expect(reasonOf(externalStreamPdf())).toBe("an external or abbreviated stream");
    });
    it("an inline image compressed with LZW", () => {
        expect(reasonOf(inlineLzwPdf())).toBe("an inline image filter that isn't allowed");
    });
    it("an encrypted file, not a PDF, a stream without a dictionary", () => {
        expect(reasonOf(encryptedPdf())).toBe("encrypted");
        expect(reasonOf(Buffer.from("hello"))).toBe("not a PDF");
        expect(reasonOf(Buffer.from("%PDF-1.7\n1 0 obj\nstream\nabc\nendstream\nendobj\n"))).toBe("a stream's dictionary doesn't parse");
    });
    it("a broken file with no streams passes the scan (pdfjs then fails it)", () => {
        expect(scanPdf(brokenPdf()).ok).toBe(true);
    });
});
