import { describe, expect, it } from "vitest";
import { formatNumber, GcodeProcessError, javaDouble, looksProcessed, parseTools, processGcode, TOOLS } from "../../../../server/services/gcode/processGcode";

// Expected outputs worked out by hand from GCodeProcessor.java.
describe("processGcode (port of GCodeProcessor.java)", () => {
    it("the built-in tool table", () => {
        expect([...TOOLS.values()]).toEqual([
            { number: 1, offset: 0, description: "End Drill", spindel: 180, feed: 1 },
            { number: 2, offset: 0, description: "MILL 6mm 2F", spindel: 300, feed: 600 },
        ]);
    });

    it("a numbered file: renumbers, drops G28, splits G80 Z, setup change, tool changes, closing lines", () => {
        const input = [
            "N10 G90 G21",
            "N20 G28 G91 Z0",
            "N30 T1 M06",
            "N40 G00 Z25.0",
            "N50 G01 Z-3.5 F100",
            "N60 G80 Z10",
            "N70 Z999",
            "N80 T2 M6",
            "N90 G00 X5 Y5 Z.5",
            "N100 M30",
            "",
        ].join("\n");
        expect(processGcode(input).split("\n")).toEqual([
            "N10 G90 G21",
            "N11 T1 M06",
            "N12 G92.1 (reset G92 offsets)",
            "N13 M00 (  Make SURE that the tool tip is set to the correct height for the first move!)",
            "N14 M00 (Tool Change - End Drill      Spindel 180.0      Feed 1.0      Height  SAME as current)",
            "N15 G00 Z25.0",
            "N16 G01 Z-3.5 F100",
            "N17 G80",
            "N18 G00 Z10",
            "N19 G00 Z30.0",
            "N20 M00 (Setup Change - Setup 2)",
            "N21 T2 M6",
            "N22 M00 (Tool Change - MILL 6mm 2F      Spindel 300.0      Feed 600.0      Height  SAME as current)",
            "N23 G00 X5 Y5 Z.5",
            "N24 M30",
            // The Java's ending: the G92.1 reuses the last N, and the last line is repeated (not moved).
            "N24 G92.1 (reset G92 offsets)",
            "N25 M30",
            "",
        ]);
    });

    it("an unnumbered file with offsets: G92 shifts, ABOVE / BELOW, setup height from the last Z", () => {
        const tools = parseTools("1,0.0,Drill,220,1500\n5,20,Mill,350,1500\n3,-4,Short,100,200");
        const input = ["T1 M6", "G00 Z10.25", "T5 M06", "G01 Z-2", "T3 M6", "Z999", "G00 X1"].join("\n");
        expect(processGcode(input, tools).split("\n")).toEqual([
            "T1 M6",
            "G92.1 (reset G92 offsets)",
            "M00 (  Make SURE that the tool tip is set to the correct height for the first move!)",
            "M00 (Tool Change - Drill      Spindel 220.0      Feed 1500.0      Height  SAME as current)",
            "G00 Z10.25",
            "T5 M06",
            "G92 Z30.25",
            "M00 (Tool Change - Mill      Spindel 350.0      Feed 1500.0      Height  20.0mm ABOVE current)",
            "G01 Z-2",
            "T3 M6",
            "G92 Z-6.0",
            "M00 (Tool Change - Short      Spindel 100.0      Feed 200.0      Height  -4.0mm BELOW current)",
            "G00 Z20.0",
            "M00 (Setup Change - Setup 2)",
            "G00 X1",
            "G92.1 (reset G92 offsets)",
            // The Java drops the first word even without numbering.
            "X1",
            "",
        ]);
    });

    it("keeps what's before G28, keeps CRLF line endings and drops a BOM", () => {
        expect(processGcode("\uFEFFG00 X0 G28 Y0\r\nM30\r\n")).toBe("G00 X0\r\nM30\r\nG92.1 (reset G92 offsets)\r\nM30\r\n");
    });

    it("an unknown or missing tool: the Java's message", () => {
        expect(() => processGcode("G00 Z5\n  T9 M6  \n")).toThrow(new GcodeProcessError(
            'Unknown or missing tool at line: "T9 M6". Check that a valid T-word (defined in tools.csv) precedes this M06.'));
        expect(() => processGcode("N5 M06\n")).toThrow(/Unknown or missing tool at line: "N5 M06"/);
        // A later unknown T forgets the known one.
        expect(() => processGcode("T1 M6\nT7\nM6\n")).toThrow(/at line: "M6"/);
    });

    it("refuses a decimal N and an empty file", () => {
        expect(() => processGcode("N10.5 G00 X1\n")).toThrow(GcodeProcessError);
        expect(() => processGcode("")).toThrow(GcodeProcessError);
        expect(() => processGcode("G28\n")).toThrow(GcodeProcessError);
    });

    it("guards: input lines, output bytes (stops as soon as it's past), quoted lines cut to 120 characters", () => {
        expect(() => processGcode("G00 X1\n".repeat(11), TOOLS, { maxInputLines: 10 })).toThrow(/11 lines; up to 10/);
        expect(processGcode("G00 X1\n".repeat(10), TOOLS, { maxInputLines: 10 })).toContain("G00 X1");
        // Every M6 adds three lines: a small input passes a small output cap.
        expect(() => processGcode("T1 M6\n".repeat(50), TOOLS, { maxOutputBytes: 1000 })).toThrow(new GcodeProcessError("The processed file would be larger than 20 MB."));
        expect(() => processGcode("Z999\n".repeat(50), TOOLS, { maxOutputBytes: 500 })).toThrow(GcodeProcessError);
        const out = processGcode("G00 X1\nM30\n");
        expect(processGcode("G00 X1\nM30\n", TOOLS, { maxOutputBytes: Buffer.byteLength(out) })).toBe(out);
        expect(() => processGcode("G00 X1\nM30\n", TOOLS, { maxOutputBytes: Buffer.byteLength(out) - 1 })).toThrow(GcodeProcessError);
        const long = `T9 M6 (${"x".repeat(5000)})`;
        try {
            processGcode(long);
            expect.unreachable();
        } catch (err) {
            expect((err as Error).message).toContain(`"${long.slice(0, 120)}…"`);
            expect((err as Error).message.length).toBeLessThan(250);
        }
        // The defaults: 200k lines in, 20 MB out (the worst case stops early, not after building it all).
        const started = Date.now();
        expect(() => processGcode(`T1 M6 (${"x".repeat(30)})\n`.repeat(200_000))).toThrow(/larger than 20 MB/);
        expect(Date.now() - started).toBeLessThan(5000);
        expect(() => processGcode("G0\n".repeat(200_001))).toThrow(/up to 200000/);
    });

    it("looksProcessed sees its own output", () => {
        expect(looksProcessed(processGcode("G00 X1\nM30\n"))).toBe(true);
        expect(looksProcessed("G00 X1\nM30\n")).toBe(false);
    });
});

describe("Java number formatting", () => {
    it("formatNumber: BigDecimal.valueOf, 4 decimals HALF_UP, stripped, always a point", () => {
        expect(formatNumber(30)).toBe("30.0");
        expect(formatNumber(2.5)).toBe("2.5");
        expect(formatNumber(1.00005)).toBe("1.0001");
        expect(formatNumber(-3.14159)).toBe("-3.1416");
        expect(formatNumber(9.99996)).toBe("10.0");
        expect(formatNumber(-0.00001)).toBe("0.0");
        expect(formatNumber(1e-7)).toBe("0.0");
        expect(formatNumber(1e21)).toBe("1000000000000000000000.0");
    });

    it("javaDouble: Double.toString", () => {
        expect(javaDouble(180)).toBe("180.0");
        expect(javaDouble(-20)).toBe("-20.0");
        expect(javaDouble(0.1 + 0.2)).toBe("0.30000000000000004");
        expect(javaDouble(1e-5)).toBe("1.0E-5");
        expect(javaDouble(1.5e7)).toBe("1.5E7");
    });
});
