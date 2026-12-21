/** #40 / security review D2: a production file's type comes from its bytes. */
import { describe, expect, it } from "vitest";
import { cleanText, displayLabel, sniffFile } from "../../../../server/lib/fileSniff";

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16]);
const WEBP = Buffer.concat([Buffer.from("RIFF"), Buffer.from([0, 0, 0, 0]), Buffer.from("WEBPVP8 ")]);

describe("pictures", () => {
    it("PNG, JPEG and WebP by their magic bytes", () => {
        expect(sniffFile("picture", PNG)).toEqual({ mimeType: "image/png", ext: "png" });
        expect(sniffFile("picture", JPEG)).toEqual({ mimeType: "image/jpeg", ext: "jpg" });
        expect(sniffFile("picture", WEBP)).toEqual({ mimeType: "image/webp", ext: "webp" });
    });
    it("nothing else: SVG, GIF, HEIC, zip, a PNG name on text", () => {
        for (const body of [
            '<svg xmlns="http://www.w3.org/2000/svg"></svg>', "GIF89a....", "\0\0\0\u0018ftypheic", "PK\u0003\u0004zip", "not a png",
        ]) expect(sniffFile("picture", Buffer.from(body, "latin1"))).toBeNull();
        expect(sniffFile("picture", Buffer.alloc(0))).toBeNull();
    });
});

describe("G-code", () => {
    it("plain UTF-8 text (CR, LF, tab, a BOM and Hebrew comments are fine)", () => {
        expect(sniffFile("gcode", Buffer.from("%\r\nO1000 (פלטה)\nG21\tG90\nM30\n%"))).toEqual({ mimeType: "text/plain", ext: "nc" });
        expect(sniffFile("gcode", Buffer.from("\uFEFFG0 X0 Y0"))).not.toBeNull();
    });
    it("not HTML, XML or SVG, even after white space or a BOM", () => {
        for (const body of ["<html><script>alert(1)</script>", "  \n<svg/>", "\uFEFF<?xml version='1.0'?>", "<!DOCTYPE html>"]) {
            expect(sniffFile("gcode", Buffer.from(body))).toBeNull();
        }
    });
    it("not binary: NUL or other control characters, or invalid UTF-8", () => {
        expect(sniffFile("gcode", Buffer.from("G0 X0\0"))).toBeNull();
        expect(sniffFile("gcode", Buffer.from("MZ\u0090\u0003"))).toBeNull();
        expect(sniffFile("gcode", Buffer.from([0x47, 0x30, 0xc3, 0x28]))).toBeNull();
        expect(sniffFile("gcode", Buffer.from([0x7f, 0x45, 0x4c, 0x46]))).toBeNull();
        expect(sniffFile("gcode", Buffer.alloc(0))).toBeNull();
    });
});

describe("drawings", () => {
    it("PDF only", () => {
        expect(sniffFile("drawing", Buffer.from("%PDF-1.7\n..."))).toEqual({ mimeType: "application/pdf", ext: "pdf" });
        expect(sniffFile("drawing", PNG)).toBeNull();
        expect(sniffFile("drawing", Buffer.from("<html>%PDF-"))).toBeNull();
    });
});

describe("labels and names", () => {
    it("a display label: no path, no control or direction characters, capped", () => {
        expect(displayLabel("C:\\cam\\..\\plate op1.nc")).toBe("plate op1.nc");
        expect(displayLabel("../../etc/passwd")).toBe("passwd");
        expect(displayLabel("a\u202Egnp.exe")).toBe("agnp.exe");
        expect(displayLabel("x".repeat(500))).toHaveLength(120);
        expect(displayLabel(5)).toBe("");
    });
    it("cleanText keeps slashes (the Drive name turns them into -)", () => {
        expect(cleanText(" 2714/1000\n\t A ", 80)).toBe("2714/1000 A");
    });
});
