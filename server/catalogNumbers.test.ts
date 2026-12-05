/**
 * The server and the panel must compare catalog numbers the same way: the
 * panel decides which rows are "the same part", the server which record a
 * number belongs to.
 */
import { describe, expect, it } from "vitest";
import { catalogKeyOf, catalogKeyQuery, normalizeCatalogNumber, preferredOf } from "./catalogNumbers";
import { normalizeCatalogNumber as panelRule } from "../src/assembly-extension/sameParts";

const CASES = [
    "2714-1102", " 2714-1102 ", "2714-1102\t", "ab-12", "Ab-12", "", "   ", null, undefined, 12,
    "N/A", "n/a", "NA", "na", "-", "---", "_", "?", "???", "TBD", "tba", "none", "NONE", "x", "XX",
    "x1", "N/A2", "WCP-0941", "2710 3005", "0", "–",
];

describe("normalizeCatalogNumber", () => {
    it.each(CASES.map((value) => [JSON.stringify(value), value]))("agrees with the panel on %s", (_, value) => {
        expect(normalizeCatalogNumber(value)).toBe(panelRule(value));
    });
    it("trims, upper-cases and drops placeholders", () => {
        expect(normalizeCatalogNumber(" ab-12 ")).toBe("AB-12");
        expect(normalizeCatalogNumber("n/a")).toBe("");
    });
});

describe("catalogKeyOf", () => {
    it("is the number for a made part", () => {
        expect(catalogKeyOf({ catalogNumber: "2714-1102 " })).toBe("2714-1102");
    });
    it("is empty for bought parts (Standard Content, marked standard, vendor)", () => {
        expect(catalogKeyOf({ catalogNumber: "WCP-0941", isStandardContent: true })).toBe("");
        expect(catalogKeyOf({ catalogNumber: "WCP-0941", markedStandard: true })).toBe("");
        expect(catalogKeyOf({ catalogNumber: "WCP-0941", vendor: "WCP" })).toBe("");
        expect(catalogKeyOf({ catalogNumber: "WCP-0941", vendor: "  " })).toBe("WCP-0941");
    });
    it("is empty without a number", () => {
        expect(catalogKeyOf({ catalogNumber: "N/A" })).toBe("");
        expect(catalogKeyOf(null)).toBe("");
    });
});

describe("catalogKeyQuery", () => {
    it("matches the stored key or the raw number, case and spaces aside, as literal text", () => {
        const query = catalogKeyQuery(["A.1"]);
        const regex: RegExp = query.$or[1].catalogNumber.$in[0];
        expect(query.$or[0]).toEqual({ catalogKey: { $in: ["A.1"] } });
        expect(regex.test(" a.1 ")).toBe(true);
        expect(regex.test("AX1")).toBe(false);
    });
});

describe("preferredOf", () => {
    it("is the most recently saved", () => {
        expect(preferredOf([{ id: "a", updatedAt: "2026-12-02" }, { id: "b", updatedAt: "2026-12-03" }])?.id).toBe("b");
        expect(preferredOf([])).toBeNull();
    });
});
