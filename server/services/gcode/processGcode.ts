/**
 * G-code "Process" (#59): a TypeScript port of the team's GCodeProcessor.java,
 * kept line-for-line in behaviour (including its quirks: see the notes below).
 * Pure: text in, text out; throws GcodeProcessError (its message is safe to
 * show the user) when the file can't be processed.
 *
 * What it does, per line:
 * - removes the N word (and anything before it) and renumbers from the first
 *   N number seen (only when that number is above 0);
 * - splits "G80 Z<v>" into "G80" and "G00 Z<v>";
 * - drops G28 and everything after it (the whole line if nothing is before it);
 * - tracks the last T word and the last Z value;
 * - Z999 is a setup-change marker: replaced by a retract to
 *   ceil((lastZ + 20) / 5) * 5 and an "M00 (Setup Change - Setup n)" stop;
 * - after each M6/M06: G92.1 + a height check stop for the first tool, then
 *   a G92 Z shift when the tool's offset differs from the first tool's, and a
 *   "M00 (Tool Change - ...)" stop with the tool's data;
 * - at the end: "G92.1" and the last line repeated without its first word.
 *
 * Quirks kept from the Java (reported, not changed):
 * - the last line is repeated after the closing G92.1 but not removed, and
 *   the G92.1 gets the same N number as it;
 * - a file whose first N is N0 (or negative) isn't renumbered at all;
 * - an N word in the middle of a line drops the text before it;
 * - "G0Z5" (no space before Z) isn't seen as a Z move (word boundary).
 */

export interface Tool {
    number: number;
    /** Z offset, measured from the same reference for every tool; only differences are used. */
    offset: number;
    description: string;
    spindel: number;
    feed: number;
}

/** The tool table (the Java's tools.csv): number,offset,description,spindel,feed. */
export const TOOLS_CSV = [
    "# GCodeProcessor tool table - edit as needed",
    "# number,offset,description,spindel,feed",
    "1,0.0,End Drill,180,1",
    "2,0.0,MILL 6mm 2F,300,600",
].join("\n");

export class GcodeProcessError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "GcodeProcessError";
    }
}

/** Java's String.trim(): every char up to U+0020 at both ends. */
// oxlint-disable-next-line no-control-regex -- Java trims control characters too
const javaTrim = (s: string) => s.replace(/^[\u0000-\u0020]+|[\u0000-\u0020]+$/g, "");

/** Double.parseDouble for the plain decimal forms the table and the regexes allow. */
function parseDouble(s: string): number {
    const t = javaTrim(s);
    if (!/^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?$/.test(t)) throw new Error(`not a number: ${s}`);
    return Number(t);
}

export function parseTools(csv: string): Map<number, Tool> {
    const tools = new Map<number, Tool>();
    for (const rawLine of csv.split(/\r\n|\r|\n/)) {
        const line = javaTrim(rawLine);
        if (line === "" || line.startsWith("#")) continue;
        const parts = line.split(",");
        if (parts.length !== 5) throw new Error(`Invalid tool line (expected number,offset,description,spindel,feed): "${rawLine}"`);
        const numberText = javaTrim(parts[0]);
        if (!/^[+-]?\d+$/.test(numberText)) throw new Error(`Invalid number in tool line: "${rawLine}"`);
        const number = Number(numberText);
        tools.set(number, { number, offset: parseDouble(parts[1]), description: javaTrim(parts[2]), spindel: parseDouble(parts[3]), feed: parseDouble(parts[4]) });
    }
    return tools;
}

export const TOOLS: ReadonlyMap<number, Tool> = parseTools(TOOLS_CSV);

/** Java's Double.toString (what "" + aDouble prints): "180.0", "-20.0", "1.0E-5", "1.5E7". */
export function javaDouble(v: number): string {
    if (Number.isNaN(v)) return "NaN";
    if (!Number.isFinite(v)) return v > 0 ? "Infinity" : "-Infinity";
    if (v === 0) return Object.is(v, -0) ? "-0.0" : "0.0";
    const abs = Math.abs(v);
    if (abs >= 1e-3 && abs < 1e7) {
        const s = String(v);
        return s.includes(".") ? s : `${s}.0`;
    }
    const [mantissa, exp] = v.toExponential().split("e");
    return `${mantissa.includes(".") ? mantissa : `${mantissa}.0`}E${Number(exp)}`;
}

/** Plain decimal digits of a finite number (no exponent), shortest round-trip like BigDecimal.valueOf. */
function plainDecimal(v: number): string {
    const s = String(v);
    if (!/e/i.test(s)) return s;
    const [mantissa, expText] = s.split(/e/i);
    const exp = Number(expText);
    const negative = mantissa.startsWith("-");
    const [intPart, fracPart = ""] = mantissa.replace("-", "").split(".");
    const digits = intPart + fracPart;
    const point = intPart.length + exp;
    const body = point <= 0 ? `0.${"0".repeat(-point)}${digits}`
        : point >= digits.length ? digits + "0".repeat(point - digits.length)
            : `${digits.slice(0, point)}.${digits.slice(point)}`;
    return (negative ? "-" : "") + body;
}

/** The Java's formatNumber: 4 decimals HALF_UP, trailing zeros stripped, always with a ".". */
export function formatNumber(value: number): string {
    const s = plainDecimal(value);
    const negative = s.startsWith("-");
    let [intPart, frac = ""] = s.replace("-", "").split(".");
    if (frac.length > 4) {
        const roundUp = frac[4] >= "5";
        frac = frac.slice(0, 4);
        if (roundUp) {
            // Add one at the 4th decimal, carrying into the integer part.
            const all = (intPart + frac).split("").map(Number);
            let i = all.length - 1;
            while (i >= 0) {
                if (all[i] < 9) { all[i]++; break; }
                all[i] = 0;
                i--;
            }
            const joined = (i < 0 ? "1" : "") + all.join("");
            intPart = joined.slice(0, joined.length - 4);
            frac = joined.slice(joined.length - 4);
        }
    }
    frac = frac.replace(/0+$/, "");
    intPart = intPart.replace(/^0+(?=\d)/, "");
    const zero = /^0*$/.test(intPart) && frac === "";
    return `${negative && !zero ? "-" : ""}${intPart}.${frac === "" ? "0" : frac}`;
}

const G28 = /\bG28\b/i;
// Java's \s is ASCII whitespace only.
// oxlint-disable-next-line no-control-regex -- \x0B is part of Java's \s
const G80 = /\bG80[ \t\n\x0B\f\r]Z/i;
const T_WORD = /\bT(\d{1,2})\b/i;
const M06 = /\bM0?6\b/i;
const Z_WORD = /\bZ(-?(?:\d*\.\d+|\d+))\b/i;
const N_WORD = /\bN(-?\d+(\.\d+)?)\b/i;

const SETUP_CHANGE_Z_MARKER = 999.0;
const SETUP_CHANGE_CLEARANCE = 20.0;
const SETUP_CHANGE_ROUNDING = 5.0;
const RESET_G92 = "G92.1 (reset G92 offsets)";

/** Whether the text already went through the processor (its closing G92.1 comment). */
export function looksProcessed(text: string): boolean {
    return text.includes(RESET_G92);
}

/** Guards (not the Java's): the most input lines, and output bytes (the production file cap). */
export const MAX_INPUT_LINES = 200_000;
export const MAX_OUTPUT_BYTES = 20 * 1024 * 1024;
/** Longest piece of a file's line quoted in an error. */
const QUOTE_MAX = 120;
const quote = (rawLine: string) => {
    const t = javaTrim(rawLine);
    return t.length > QUOTE_MAX ? `${t.slice(0, QUOTE_MAX)}…` : t;
};

export interface ProcessLimits {
    maxInputLines?: number;
    maxOutputBytes?: number;
}

/**
 * Process one G-code file's text. Line endings: the input's (CRLF if it has
 * any), always ending with one. Throws GcodeProcessError past the limits, as
 * soon as the output would pass maxOutputBytes (the output can be many times
 * the input: every M6 adds three lines).
 */
export function processGcode(text: string, tools: ReadonlyMap<number, Tool> = TOOLS, limits: ProcessLimits = {}): string {
    const maxInputLines = limits.maxInputLines ?? MAX_INPUT_LINES;
    const maxOutputBytes = limits.maxOutputBytes ?? MAX_OUTPUT_BYTES;
    const input = text.replace(/^\uFEFF/, "");
    const eol = input.includes("\r\n") ? "\r\n" : "\n";
    // Like Files.readAllLines: \n, \r\n or \r; a final line break adds no empty line.
    const inputLines = input.split(/\r\n|\r|\n/);
    if (inputLines.length && inputLines[inputLines.length - 1] === "") inputLines.pop();
    if (inputLines.length > maxInputLines) {
        throw new GcodeProcessError(`The file has ${inputLines.length} lines; up to ${maxInputLines} can be processed.`);
    }

    let lineNumber = -1;
    const str = (line: string) => (lineNumber > 0 ? `N${lineNumber++} ${line}` : line);
    const output: string[] = [];
    let outputBytes = 0;
    const emit = (line: string) => {
        outputBytes += Buffer.byteLength(line, "utf8") + eol.length;
        if (outputBytes > maxOutputBytes) throw new GcodeProcessError("The processed file would be larger than 20 MB.");
        output.push(line);
    };

    let firstTool: Tool | null = null;
    let nextTool: Tool | null = null;
    let lastZ = 0.0;
    let setupNum = 1;

    for (const rawLine of inputLines) {
        let line = rawLine;

        const nMatch = N_WORD.exec(line);
        if (nMatch) {
            // Integer.parseInt: whole numbers within int range only.
            const lastN = Number(nMatch[1]);
            if (nMatch[2] !== undefined || lastN > 2147483647 || lastN < -2147483648) {
                throw new GcodeProcessError(`Bad line number at line: "${quote(rawLine)}". N numbers must be whole numbers.`);
            }
            if (lineNumber === -1) lineNumber = lastN;
            line = javaTrim(line.substring(nMatch.index + nMatch[0].length));
        }

        const g80 = G80.exec(line);
        if (g80) {
            emit(str(line.substring(0, g80.index + 3)));
            line = "G00 " + line.substring(g80.index + 4);
        }

        const g28 = G28.exec(line);
        if (g28) {
            const remainder = javaTrim(line.substring(0, g28.index));
            if (remainder === "") continue;
            line = remainder;
        }

        const tMatch = T_WORD.exec(line);
        if (tMatch) nextTool = tools.get(Number(tMatch[1])) ?? null;

        const zMatch = Z_WORD.exec(line);
        if (zMatch) {
            let nextZ = Number(zMatch[1]);
            if (nextZ === SETUP_CHANGE_Z_MARKER) {
                setupNum++;
                nextZ = Math.ceil((lastZ + SETUP_CHANGE_CLEARANCE) / SETUP_CHANGE_ROUNDING) * SETUP_CHANGE_ROUNDING;
                emit(str("G00 Z" + formatNumber(nextZ)));
                emit(str(`M00 (Setup Change - Setup ${setupNum})`));
                lastZ = nextZ;
                continue;
            }
            lastZ = nextZ;
        }

        emit(str(line));
        if (M06.test(line)) {
            if (!nextTool) {
                throw new GcodeProcessError(`Unknown or missing tool at line: "${quote(rawLine)}". Check that a valid T-word (defined in tools.csv) precedes this M06.`);
            }
            let offset = 0.0;
            if (!firstTool) {
                firstTool = nextTool;
                emit(str(RESET_G92));
                emit(str("M00 (  Make SURE that the tool tip is set to the correct height for the first move!)"));
            } else {
                offset = nextTool.offset - firstTool.offset;
                if (offset !== 0) emit(str("G92 Z" + formatNumber(lastZ + offset)));
            }
            const offsetStr = offset < 0 ? ` ${javaDouble(offset)}mm BELOW current`
                : offset > 0 ? ` ${javaDouble(offset)}mm ABOVE current` : " SAME as current";
            emit(str(`M00 (Tool Change - ${nextTool.description}      Spindel ${javaDouble(nextTool.spindel)}      Feed ${javaDouble(nextTool.feed)}      Height ${offsetStr})`));
        }
    }
    // The Java crashes here on an empty result.
    if (output.length === 0) throw new GcodeProcessError("The file has no G-code lines to process.");
    const last = output[output.length - 1];
    lineNumber--;
    emit(str(RESET_G92));
    emit(str(last.substring(last.indexOf(" ") + 1)));
    return output.join(eol) + eol;
}
