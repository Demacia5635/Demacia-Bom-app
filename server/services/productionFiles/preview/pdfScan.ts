/**
 * A drawing PDF's streams, checked before pdfjs sees the file (drawing
 * previews; security review: fail closed). The PDF is untrusted, and pdfjs
 * holds a decompressed stream in memory outside the JS heap limit, so a small
 * file could inflate to gigabytes. Every stream (content, image, object and
 * xref streams, every incremental update) is found here, and:
 *
 * - objects are read forwards from their "N G obj" header with a tokenizer
 *   that knows literal and hex strings, comments and names, so text inside a
 *   string can't hide or fake a dictionary;
 * - a stream dictionary may not hold an escaped name (#xx: pdfjs decodes
 *   /Fil#74er as /Filter), an external stream (/F, /FFilter, /FDecodeParms)
 *   or an abbreviated key (/DP);
 * - its filter is none, FlateDecode, DCTDecode or JPXDecode, or the chain
 *   [/FlateDecode /DCTDecode|/JPXDecode]; anything else (LZW, RunLength,
 *   ASCII85, CCITT, JBIG2, Crypt, a second Flate) means no preview;
 * - DecodeParms may only hold the image and predictor keys pdfjs reads;
 * - "stream" must be followed by an end of line; an indirect /Length must
 *   resolve to one integer object and land on "endstream" (a fake
 *   "endstream" inside the data can't shorten what's checked);
 * - every "stream" keyword in the file must belong to an object read here,
 *   and no "stream" or "N G obj" may appear inside any stream's raw data
 *   (pdfjs rebuilds a broken object table by scanning the raw bytes, so an
 *   object hidden in another stream's data would be read there);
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
const MAX_DEPTH = 32;

export type ScanResult = { ok: true; streams: number; inflatedBytes: number } | { ok: false; reason: string };

const FLATE = "FlateDecode";
const LAST_ONLY = new Set(["DCTDecode", "JPXDecode"]);
/** DecodeParms keys pdfjs reads for Flate predictors and DCT. */
const PARM_KEYS = new Set(["Predictor", "Colors", "BitsPerComponent", "Columns", "ColorTransform"]);
/** Keys that point a stream at another file, or abbreviate (inline-image style). */
const REFUSED_KEYS = new Set(["F", "FFilter", "FDecodeParms", "DP"]);
const INLINE_OK = new Set(["DCT", "DCTDecode"]);

class Refusal extends Error {}
const refuse = (reason: string): never => { throw new Refusal(reason); };

const isSpace = (c: string) => c === " " || c === "\n" || c === "\r" || c === "\t" || c === "\f" || c === "\0";
const isDelimiter = (c: string) => isSpace(c) || "()<>[]{}/%".includes(c);

/** A parsed value: what the checks need, with where it ends. */
type Value =
    | { type: "dict"; entries: Map<string, Value>; end: number }
    | { type: "array"; items: Value[]; end: number }
    | { type: "name"; name: string; end: number }
    | { type: "number"; value: number; end: number }
    | { type: "ref"; num: number; gen: number; end: number }
    | { type: "other"; end: number };

/** Reads PDF values forwards from a position (strings, hex strings, comments and names understood). */
class Reader {
    constructor(private text: string, private strictNames: boolean) {}

    /** The position after whitespace and comments. */
    skip(at: number): number {
        const t = this.text;
        while (at < t.length) {
            if (isSpace(t[at])) at++;
            else if (t[at] === "%") { while (at < t.length && t[at] !== "\n" && t[at] !== "\r") at++; }
            else break;
        }
        return at;
    }

    private word(at: number): { word: string; end: number } {
        let end = at;
        while (end < this.text.length && !isDelimiter(this.text[end])) end++;
        return { word: this.text.slice(at, end), end };
    }

    value(at: number, depth = 0): Value {
        if (depth > MAX_DEPTH) refuse("objects nested too deep");
        const t = this.text;
        at = this.skip(at);
        if (at >= t.length) refuse("an object that doesn't end");
        const c = t[at];
        if (t.startsWith("<<", at)) {
            const entries = new Map<string, Value>();
            let i = this.skip(at + 2);
            while (!t.startsWith(">>", i)) {
                if (i >= t.length) refuse("a dictionary that doesn't end");
                const key = this.value(i, depth + 1);
                if (key.type !== "name") refuse("a dictionary key that isn't a name");
                const val = this.value(key.end, depth + 1);
                entries.set((key as { name: string }).name, val);
                i = this.skip(val.end);
            }
            return { type: "dict", entries, end: i + 2 };
        }
        if (c === "[") {
            const items: Value[] = [];
            let i = this.skip(at + 1);
            while (t[i] !== "]") {
                if (i >= t.length) refuse("an array that doesn't end");
                const item = this.value(i, depth + 1);
                items.push(item);
                i = this.skip(item.end);
            }
            return { type: "array", items, end: i + 1 };
        }
        if (c === "(") {
            let level = 0;
            for (let i = at; i < t.length; i++) {
                if (t[i] === "\\") { i++; continue; }
                if (t[i] === "(") level++;
                else if (t[i] === ")" && --level === 0) return { type: "other", end: i + 1 };
            }
            return refuse("a string that doesn't end");
        }
        if (c === "<") {
            const close = t.indexOf(">", at + 1);
            if (close < 0 || !/^[0-9A-Fa-f\s]*$/.test(t.slice(at + 1, close))) refuse("a hex string that doesn't parse");
            return { type: "other", end: close + 1 };
        }
        if (c === "/") {
            const { word, end } = this.word(at + 1);
            if (this.strictNames && word.includes("#")) refuse("an escaped name in a stream dictionary");
            return { type: "name", name: word, end };
        }
        if (/[0-9+\-.]/.test(c)) {
            const first = this.word(at);
            const num = Number(first.word);
            if (!Number.isFinite(num)) refuse("a number that doesn't parse");
            // "N G R": a reference.
            const m = /^\s+(\d+)\s+R(?=[\s()<>[\]{}/%]|$)/.exec(t.slice(first.end, first.end + 32));
            if (/^\d+$/.test(first.word) && m) return { type: "ref", num, gen: Number(m[1]), end: first.end + m[0].length };
            return { type: "number", value: num, end: first.end };
        }
        const { word, end } = this.word(at);
        if (!word) refuse("an unexpected character in an object");
        return { type: "other", end };
    }
}

const namesOf = (v: Value | undefined): string[] | null => {
    if (!v) return [];
    if (v.type === "name") return [v.name];
    if (v.type === "array") return v.items.every((i) => i.type === "name") ? v.items.map((i) => (i as { name: string }).name) : null;
    return null;
};

/** Whether a filter list is one this scan can vouch for. */
function filtersAllowed(filters: string[]): boolean {
    if (filters.length === 0) return true;
    if (filters.length === 1) return filters[0] === FLATE || LAST_ONLY.has(filters[0]);
    return filters.length === 2 && filters[0] === FLATE && LAST_ONLY.has(filters[1]);
}

/** DecodeParms: absent, null, or dictionaries (alone or in an array) of known keys with number or boolean values. */
function parmsAllowed(v: Value | undefined, text: string): boolean {
    if (!v) return true;
    const one = (p: Value) => {
        if (p.type === "other") return /^null/.test(text.slice(p.end - 4, p.end));
        if (p.type !== "dict") return false;
        for (const [key, val] of p.entries) {
            if (!PARM_KEYS.has(key)) return false;
            if (val.type !== "number" && !(val.type === "other" && /(true|false)$/.test(text.slice(val.end - 5, val.end)))) return false;
        }
        return true;
    };
    return v.type === "array" ? v.items.every(one) : one(v);
}

/** Inline images (BI ... ID) in a decompressed content stream: only uncompressed or DCT ones, no escaped names. */
function inlineImagesAllowed(content: Buffer): boolean {
    const text = content.toString("latin1");
    if (!/(^|\s)BI\s/.test(text)) return true;
    for (const m of text.matchAll(/(?:^|\s)BI\s([\s\S]{0,4000}?)\sID\s/g)) {
        const dict = m[1];
        if (/\/[^\s/[\]()<>]*#/.test(dict)) return false;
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

/** An indirect length: the one integer every "N G obj <int> endobj" in the file gives, or null. */
function resolveLength(text: string, num: number, gen: number): number | null {
    const values = new Set<number>();
    for (const m of text.matchAll(new RegExp(`(?:^|[^0-9])${num}\\s+${gen}\\s+obj\\s+(\\d+)\\s+endobj`, "g"))) values.add(Number(m[1]));
    return values.size === 1 ? [...values][0] : null;
}

/** Checks every stream of the PDF; ok with what was inflated, or the reason for no preview. */
export function scanPdf(pdf: Buffer): ScanResult {
    try {
        return scan(pdf);
    } catch (err) {
        if (err instanceof Refusal) return { ok: false, reason: err.message };
        return { ok: false, reason: "a structure the scan can't read" };
    }
}

function scan(pdf: Buffer): ScanResult {
    const text = pdf.toString("latin1");
    if (!text.slice(0, 1024).includes("%PDF-")) refuse("not a PDF");
    if (/\/Encrypt\b/.test(text)) refuse("encrypted");
    const loose = new Reader(text, false);
    const strict = new Reader(text, true);
    /** "stream" keywords read as streams, and the data ranges checked. */
    const keywords = new Set<number>();
    const ranges: [number, number][] = [];
    let streams = 0;
    let total = 0;
    const header = /(\d+)\s+(\d+)\s+obj(?=[\s()<>[\]{}/%])/g;
    for (let h = header.exec(text); h; h = header.exec(text)) {
        if (h.index > 0 && /[0-9]/.test(text[h.index - 1])) continue;
        const bodyAt = h.index + h[0].length;
        const first = loose.value(bodyAt);
        const after = loose.skip(first.end);
        if (first.type !== "dict" || !text.startsWith("stream", after)) {
            header.lastIndex = first.end;
            continue;
        }
        // A stream: its dictionary read again, strictly (no escaped names).
        if (++streams > MAX_STREAMS) refuse("too many streams");
        const dict = strict.value(bodyAt) as Extract<Value, { type: "dict" }>;
        keywords.add(after);
        let start = after + "stream".length;
        if (text.startsWith("\r\n", start)) start += 2;
        else if (text[start] === "\n" || text[start] === "\r") start += 1;
        else refuse("a stream keyword without an end of line");
        for (const key of dict.entries.keys()) if (REFUSED_KEYS.has(key)) refuse("an external or abbreviated stream");
        const filters = namesOf(dict.entries.get("Filter"));
        if (!filters || !filtersAllowed(filters)) refuse("a stream filter that isn't allowed");
        if (!parmsAllowed(dict.entries.get("DecodeParms"), text)) refuse("DecodeParms that aren't allowed");
        const lengthValue = dict.entries.get("Length");
        const lands = (length: number) => start + length <= text.length && /^\s*endstream/.test(text.slice(start + length, start + length + 32));
        let end: number;
        if (lengthValue?.type === "ref") {
            const length = resolveLength(text, lengthValue.num, lengthValue.gen);
            if (length === null || !lands(length)) refuse("a stream length that can't be resolved");
            end = start + (length as number);
        } else if (lengthValue?.type === "number" && Number.isInteger(lengthValue.value) && lengthValue.value >= 0 && lands(lengthValue.value)) {
            end = start + lengthValue.value;
        } else {
            // A wrong or missing length: pdfjs then reads up to the first "endstream", and so does this.
            const found = text.indexOf("endstream", start);
            if (found < 0) refuse("a stream without endstream");
            end = found;
            while (end > start && (text[end - 1] === "\n" || text[end - 1] === "\r")) end--;
        }
        const data = pdf.subarray(start, end);
        const typeOf = dict.entries.get("Type");
        const special = typeOf?.type === "name" && ["XRef", "ObjStm", "XObject"].includes(typeOf.name);
        const subtype = dict.entries.get("Subtype");
        const notContent = special || subtype?.type === "name";
        if (filters![0] === FLATE) {
            const room = Math.min(MAX_STREAM_BYTES, MAX_TOTAL_BYTES - total);
            let out: Buffer;
            try {
                out = inflateSync(data, { maxOutputLength: Math.max(1, room), finishFlush: constants.Z_SYNC_FLUSH });
            } catch (err: any) {
                return refuse(err?.code === "ERR_BUFFER_TOO_LARGE" || err instanceof RangeError ? "a stream inflates too far" : "a stream that doesn't inflate");
            }
            total += out.length;
            if (filters!.length === 1 && !notContent && !inlineImagesAllowed(out)) refuse("an inline image filter that isn't allowed");
        } else {
            total += data.length;
            if (filters!.length === 0 && !notContent && !inlineImagesAllowed(data)) refuse("an inline image filter that isn't allowed");
        }
        if (total > MAX_TOTAL_BYTES) refuse("the streams inflate too far");
        ranges.push([start, end]);
        header.lastIndex = end;
    }
    // Every "stream" keyword must be one read above; none may sit inside a stream's data, and no object header either.
    const inData = (at: number) => ranges.some(([s, e]) => at >= s && at < e);
    for (const m of text.matchAll(/stream/g)) {
        if (keywords.has(m.index)) continue;
        if (text.slice(m.index - 3, m.index) === "end" && !inData(m.index)) continue;
        refuse(inData(m.index) ? "a stream keyword inside a stream's data" : "a stream keyword outside an object");
    }
    for (const m of text.matchAll(/\d+\s+\d+\s+obj/g)) if (inData(m.index)) refuse("an object inside a stream's data");
    return { ok: true, streams, inflatedBytes: total };
}
