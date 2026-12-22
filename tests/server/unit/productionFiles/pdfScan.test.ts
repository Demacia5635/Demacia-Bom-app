/**
 * The drawing-preview pre-scan (pdfScan.ts): every stream checked before
 * pdfjs sees the PDF, failing closed (security review).
 */
import { deflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { MAX_TOTAL_BYTES, scanPdf } from "../../../../server/services/productionFiles/preview/pdfScan";
import {
    brokenPdf, buildPdf, drawingPdf, encryptedPdf, escapedNamePdf, externalStreamPdf, fakeEndstreamPdf, filterChainPdf, hugePagePdf,
    hiddenObjectPdf, incrementalPdf, inlineLzwPdf, javascriptPdf, noEolPdf, objectStreamBombPdf, oddParmsPdf, stringInDictPdf, zipBombPdf,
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
        expect(reasonOf(Buffer.from("%PDF-1.7\n1 0 obj\nstream\nabc\nendstream\nendobj\n"))).toBe("a stream keyword outside an object");
    });
    it("a broken file with no streams passes the scan (pdfjs then fails it)", () => {
        expect(scanPdf(brokenPdf()).ok).toBe(true);
    });
});

describe("pdfScan: bypass attempts from the security review", () => {
    it("(a) an escaped name (/Fil#74er, /#46, /D#50, /DecodeP#61rms) in a stream dictionary", () => {
        for (const key of ["/Fil#74er /FlateDecode", "/#46 (x)", "/D#50 << >>", "/Filter /FlateDecode /DecodeP#61rms << /Foo 1 >>"]) {
            expect(reasonOf(escapedNamePdf(key))).toBe("an escaped name in a stream dictionary");
        }
    });
    it("(b) \"stream\" without an end of line, also after a comment", () => {
        expect(reasonOf(noEolPdf())).toBe("a stream keyword without an end of line");
        expect(reasonOf(noEolPdf(true))).toBe("a stream keyword without an end of line");
    });
    it("(c) an indirect /Length with a fake endstream inside: the real length is checked", () => {
        expect(reasonOf(fakeEndstreamPdf())).toBe("a stream inflates too far");
        expect(reasonOf(fakeEndstreamPdf(false))).toBe("a stream length that can't be resolved");
    });
    it("(d) strings holding << >> and stream in the dictionary don't hide the filter", () => {
        expect(reasonOf(stringInDictPdf())).toBe("a stream inflates too far");
        expect(reasonOf(stringInDictPdf("(a \\) >> \\( << stream)"))).toBe("a stream inflates too far");
    });
    it("(e) an object hidden in another stream's data, unfiltered or in stored deflate blocks", () => {
        expect(reasonOf(hiddenObjectPdf("raw"))).toBe("a stream keyword inside a stream's data");
        expect(reasonOf(hiddenObjectPdf("stored"))).toBe("a stream keyword inside a stream's data");
        const objOnly = buildPdf(["<< /Type /Catalog /Pages 2 0 R >>", "<< /Type /Pages /Kids [] /Count 0 >>", { dict: "", data: Buffer.from("q 7 0 obj Q") }]);
        expect(reasonOf(objOnly)).toBe("an object inside a stream's data");
    });
    it("a \"stream\" keyword that belongs to no object", () => {
        const pdf = Buffer.concat([drawingPdf(), Buffer.from("\n<< /Filter /LZWDecode >>\nstream\nxx\nendstream\n")]);
        expect(reasonOf(pdf)).toBe("a stream keyword outside an object");
    });
});

