/**
 * What an uploaded production file really is, from its bytes (#40, security
 * review D2): the type a client claims (extension, Content-Type) only says
 * which kinds may be tried. The sniffed type is what's stored, sent to Drive
 * and served back.
 * - pictures: PNG, JPEG or WebP by their magic bytes (never SVG, HEIC, GIF...);
 * - G-code (.nc / .gcode / .tap / .txt): text, valid UTF-8, no NUL or other
 *   control characters but tab / CR / LF / FF, and not starting (after a
 *   byte-order mark and white space) like HTML, XML or SVG ("<");
 * - drawings: PDF ("%PDF-" at the start).
 * Archives, executables and everything else are refused.
 */

export type ProductionKind = "gcode" | "picture" | "drawing";

export interface Sniffed {
    mimeType: "text/plain" | "image/png" | "image/jpeg" | "image/webp" | "application/pdf";
    /** The extension the server gives the file (never the client's). */
    ext: "nc" | "png" | "jpg" | "webp" | "pdf";
}

const startsWith = (data: Buffer, bytes: number[], at = 0) => data.length >= at + bytes.length && bytes.every((b, i) => data[at + i] === b);
const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0));

function sniffPicture(data: Buffer): Sniffed | null {
    if (startsWith(data, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { mimeType: "image/png", ext: "png" };
    if (startsWith(data, [0xff, 0xd8, 0xff])) return { mimeType: "image/jpeg", ext: "jpg" };
    if (startsWith(data, ascii("RIFF")) && startsWith(data, ascii("WEBP"), 8)) return { mimeType: "image/webp", ext: "webp" };
    return null;
}

/** Control characters G-code never has (tab, LF, FF and CR are fine). */
// oxlint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u0008\u000b\u000e-\u001f\u007f]/;

function sniffGcode(data: Buffer): Sniffed | null {
    if (data.length === 0) return null;
    let text: string;
    try {
        text = new TextDecoder("utf-8", { fatal: true }).decode(data);
    } catch {
        return null; // not valid UTF-8
    }
    if (CONTROL.test(text)) return null;
    // A byte-order mark, then white space: the first real character must not open a tag.
    if (text.replace(/^\uFEFF/, "").trimStart().startsWith("<")) return null;
    return { mimeType: "text/plain", ext: "nc" };
}

function sniffPdf(data: Buffer): Sniffed | null {
    return startsWith(data, ascii("%PDF-")) ? { mimeType: "application/pdf", ext: "pdf" } : null;
}

/** The file's real type for this kind of upload, or null when the bytes aren't one. */
export function sniffFile(kind: ProductionKind, data: Buffer): Sniffed | null {
    if (kind === "picture") return sniffPicture(data);
    if (kind === "gcode") return sniffGcode(data);
    return sniffPdf(data);
}

/** Text as shown or put in a Drive name: no control or direction characters, spaces collapsed, at most `max` characters. */
export function cleanText(raw: unknown, max: number): string {
    if (typeof raw !== "string") return "";
    return raw
        // oxlint-disable-next-line no-control-regex
        .replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, max);
}

/** A client's file name as a display label: no path, cleaned (cleanText), at most 120 characters. */
export function displayLabel(raw: unknown): string {
    if (typeof raw !== "string") return "";
    return cleanText(raw.split(/[\\/]/).pop() ?? "", 120);
}
