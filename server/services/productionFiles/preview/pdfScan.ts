/**
 * A drawing PDF's streams, checked before pdfjs sees the file (drawing
 * previews; security review: fail closed). The PDF is untrusted, and pdfjs
 * holds a decompressed stream in memory outside the JS heap limit, so a small
 * file could inflate to gigabytes. Every stream (content, image, object and
 * xref streams, every incremental update) is found here, and:
 *
 * - its dictionary must parse; external streams (/F) and abbreviated keys refuse;
 * - its filter is none, FlateDecode, DCTDecode or JPXDecode, or the chain
 *   [/FlateDecode /DCTDecode|/JPXDecode]; anything else (LZW, RunLength,
 *   ASCII85, CCITT, JBIG2, Crypt, a second Flate) means no preview;
 * - DecodeParms may only hold the image and predictor keys pdfjs reads;
 * - Flate is inflated here with zlib's output cap: at most MAX_STREAM_BYTES
 *   per stream and MAX_TOTAL_BYTES for the whole file;
 * - an inline image in a content stream may only be uncompressed or DCT;
 * - encrypted files (their streams can't be checked) refuse.
 *
 * Anything this doesn't understand is a refusal: the drawing is still saved,
 * just without a preview.
 */
import { constants, inflateSync } from "node:zlib";

export const MAX_STREAM_BYTES = 32 * 1024 * 1024;
export const MAX_TOTAL_BYTES = 64 * 1024 * 1024;
const MAX_STREAMS = 50_000;
/** Longest stream dictionary looked at, backwards from the "stream" keyword. */
const MAX_DICT_CHARS = 64 * 1024;

export type ScanResult = { ok: true; streams: number; inflatedBytes: number } | { ok: false; reason: string };

const FLATE = "FlateDecode";
const LAST_ONLY = new Set(["DCTDecode", "JPXDecode"]);
/** DecodeParms keys pdfjs reads for Flate predictors and DCT. */
const PARM_KEYS = new Set(["Predictor", "Colors", "BitsPerComponent", "Columns", "ColorTransform"]);
/** Keys that point a stream at another file, or abbreviate (inline-image style). */
const REFUSED_KEYS = /\/(F|FFilter|FDecodeParms|DP)\b/;
const INLINE_OK = new Set(["DCT", "DCTDecode"]);

const refuse = (reason: string): ScanResult => ({ ok: false, reason });

/** The stream's dictionary text (with its << >>), found backwards from the "stream" keyword; null when it doesn't parse. */
function dictBefore(text: string, at: number): string | null {
    let end = at;
    while (end > 0 && /\s/.test(text[end - 1])) end--;
    if (text.slice(end - 2, end) !== ">>") return null;
    let depth = 0;
    const stop = Math.max(0, end - MAX_DICT_CHARS);
    for (let i = end; i - 2 >= stop;) {
        const two = text.slice(i - 2, i);
        if (two === ">>") { depth++; i -= 2; continue; }
        if (two === "<<") {
            depth--;
            if (depth === 0) return text.slice(i - 2, end);
            i -= 2;
            continue;
        }
        i--;
    }
    return null;
}

/** The dictionary with its nested dictionaries and arrays of dictionaries blanked: only its own keys remain. */
function topLevel(dict: string): string {
    let depth = 0;
    let out = "";
    for (let i = 0; i < dict.length; i++) {
        const two = dict.slice(i, i + 2);
        if (two === "<<") { depth++; if (depth === 1) out += "<<"; i++; continue; }
        if (two === ">>") { if (depth === 1) out += ">>"; depth--; i++; continue; }
        out += depth === 1 ? dict[i] : depth > 1 ? " " : "";
    }
    return out;
}

/** The filter names, [] for none; null when the /Filter value isn't a name or an array of names. */
function filtersOf(top: string): string[] | null {
    if (!/\/Filter\b/.test(top)) return [];
    const m = /\/Filter\s*(\/[A-Za-z0-9]+|\[([^\]]*)\])/.exec(top);
    if (!m) return null;
    if (m[1].startsWith("/")) return [m[1].slice(1)];
    const inner = m[2].trim();
    if (inner === "") return [];
    if (!/^(\/[A-Za-z0-9]+\s*)+$/.test(inner)) return null;
    return [...inner.matchAll(/\/([A-Za-z0-9]+)/g)].map((x) => x[1]);
}

/** Whether a filter list is one this scan can vouch for. */
function filtersAllowed(filters: string[]): boolean {
    if (filters.length === 0) return true;
    if (filters.length === 1) return filters[0] === FLATE || LAST_ONLY.has(filters[0]);
    return filters.length === 2 && filters[0] === FLATE && LAST_ONLY.has(filters[1]);
}

/** DecodeParms: absent, null, or dictionaries (alone or in an array) of known keys with integer or boolean values. */
function parmsAllowed(dict: string): boolean {
    const at = /\/DecodeParms\b/.exec(dict);
    if (!at) return true;
    let rest = dict.slice(at.index + "/DecodeParms".length).trimStart();
    if (rest.startsWith("null")) return true;
    const array = rest.startsWith("[");
    if (array) rest = rest.slice(1).trimStart();
    for (;;) {
        if (array && rest.startsWith("]")) return true;
        if (array && rest.startsWith("null")) { rest = rest.slice(4).trimStart(); continue; }
        if (!rest.startsWith("<<")) return false;
        const close = rest.indexOf(">>");
        if (close < 0) return false;
        const body = rest.slice(2, close);
        if (body.includes("<<")) return false;
        const pairs = body.trim();
        if (pairs !== "") {
            const tokens = pairs.split(/\s+/).flatMap((t) => t.split(/(?=\/)/)).filter(Boolean);
            if (tokens.length % 2) return false;
            for (let i = 0; i < tokens.length; i += 2) {
                if (!tokens[i].startsWith("/") || !PARM_KEYS.has(tokens[i].slice(1))) return false;
                if (!/^(-?\d+|true|false)$/.test(tokens[i + 1])) return false;
            }
        }
        rest = rest.slice(close + 2).trimStart();
        if (!array) return true;
    }
}

/** The direct /Length, or null (indirect or missing: the data then ends at "endstream"). */
function directLength(top: string): number | null {
    const m = /\/Length\s+(\d+)(\s+\d+\s+R)?/.exec(top);
    if (!m || m[2]) return null;
    return Number(m[1]);
}

/** Inline images (BI ... ID) in a decompressed content stream: only uncompressed or DCT ones. */
function inlineImagesAllowed(content: Buffer): boolean {
    const text = content.toString("latin1");
    if (!/(^|\s)BI\s/.test(text)) return true;
    for (const m of text.matchAll(/(?:^|\s)BI\s([\s\S]{0,4000}?)\sID\s/g)) {
        const dict = m[1];
        const f = /\/(?:F|Filter)\s*(\/[A-Za-z0-9]+|\[([^\]]*)\])/.exec(dict);
        if (!f) {
            if (/\/(F|Filter)\b/.test(dict)) return false;
            continue;
        }
        const names = f[1].startsWith("/") ? [f[1].slice(1)] : [...(f[2] ?? "").matchAll(/\/([A-Za-z0-9]+)/g)].map((x) => x[1]);
        if (!names.every((n) => INLINE_OK.has(n))) return false;
    }
    return true;
}

/** Checks every stream of the PDF; ok with what was inflated, or the reason for no preview. */
export function scanPdf(pdf: Buffer): ScanResult {
    const text = pdf.toString("latin1");
    if (!text.slice(0, 1024).includes("%PDF-")) return refuse("not a PDF");
    if (/\/Encrypt\b/.test(text)) return refuse("encrypted");
    const keyword = /stream(\r\n|\n|\r)/g;
    let streams = 0;
    let total = 0;
    for (let m = keyword.exec(text); m; m = keyword.exec(text)) {
        if (text.slice(m.index - 3, m.index) === "end") continue;
        if (++streams > MAX_STREAMS) return refuse("too many streams");
        const dict = dictBefore(text, m.index);
        if (!dict) return refuse("a stream's dictionary doesn't parse");
        const top = topLevel(dict);
        if (REFUSED_KEYS.test(top)) return refuse("an external or abbreviated stream");
        const filters = filtersOf(top);
        if (!filters || !filtersAllowed(filters)) return refuse("a stream filter that isn't allowed");
        if (!parmsAllowed(dict)) return refuse("DecodeParms that aren't allowed");
        const start = m.index + m[0].length;
        let end = -1;
        const length = directLength(top);
        if (length !== null && start + length <= text.length && /^\s*endstream/.test(text.slice(start + length, start + length + 32))) end = start + length;
        else {
            const found = text.indexOf("endstream", start);
            if (found < 0) return refuse("a stream without endstream");
            end = found;
            while (end > start && (text[end - 1] === "\n" || text[end - 1] === "\r")) end--;
        }
        const data = pdf.subarray(start, end);
        if (filters[0] === FLATE) {
            const room = Math.min(MAX_STREAM_BYTES, MAX_TOTAL_BYTES - total);
            let out: Buffer;
            try {
                out = inflateSync(data, { maxOutputLength: Math.max(1, room), finishFlush: constants.Z_SYNC_FLUSH });
            } catch (err: any) {
                return refuse(err?.code === "ERR_BUFFER_TOO_LARGE" || err instanceof RangeError ? "a stream inflates too far" : "a stream that doesn't inflate");
            }
            total += out.length;
            if (filters.length === 1 && !/\/Type\s*\/(XRef|ObjStm|XObject)\b/.test(top) && !inlineImagesAllowed(out)) return refuse("an inline image filter that isn't allowed");
        } else {
            total += data.length;
            if (filters.length === 0 && !/\/Type\s*\/(XRef|ObjStm|XObject)\b/.test(top) && !inlineImagesAllowed(data)) return refuse("an inline image filter that isn't allowed");
        }
        if (total > MAX_TOTAL_BYTES) return refuse("the streams inflate too far");
        keyword.lastIndex = end;
    }
    return { ok: true, streams, inflatedBytes: total };
}
