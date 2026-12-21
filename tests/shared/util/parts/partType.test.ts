/** #44: the part type, and how older records without one are read. */
import { describe, expect, it } from "vitest";
import { isBoughtType, isPartType, partTypeOf } from "../../../../shared/util/parts/partType";
import { isPurchasedPart } from "../../../../shared/util/misc/models";
import { isBoughtAssembly } from "../../../../shared/util/bom/bomTree";

describe("partTypeOf", () => {
    it("reads a stored type", () => {
        for (const t of ["regular", "standard", "purchased"] as const) expect(partTypeOf({ partType: t, isStandardContent: true })).toBe(t);
    });
    it("derives older records: Onshape Standard Content is Standard, the old hand tick Purchased", () => {
        expect(partTypeOf({ isStandardContent: true })).toBe("standard");
        // The old hand tick was saved with isStandardContent too.
        expect(partTypeOf({ isStandardContent: true, markedStandard: true })).toBe("purchased");
        expect(partTypeOf({ markedStandard: true })).toBe("purchased");
        expect(partTypeOf({ vendor: "WCP" } as never)).toBe("regular");
        expect(partTypeOf({})).toBe("regular");
        expect(partTypeOf(null)).toBe("regular");
        expect(partTypeOf(undefined)).toBe("regular");
    });
    it("ignores an unknown stored value (derives instead)", () => {
        expect(partTypeOf({ partType: "bought", isStandardContent: true })).toBe("standard");
        expect(partTypeOf({ partType: "PURCHASED" })).toBe("regular");
    });
});

describe("isPartType / isBoughtType and the shared rules", () => {
    it("knows the three values", () => {
        expect(["regular", "standard", "purchased"].every(isPartType)).toBe(true);
        for (const v of ["", "Regular", "bought", null, undefined, 1, {}]) expect(isPartType(v)).toBe(false);
    });
    it("Standard and Purchased are bought (the old tick too); a vendor alone is not", () => {
        expect(isBoughtType({ partType: "standard" })).toBe(true);
        expect(isBoughtType({ partType: "purchased" })).toBe(true);
        expect(isBoughtType({ partType: "regular", isStandardContent: true })).toBe(false);
        expect(isPurchasedPart({ partType: "purchased" })).toBe(true);
        expect(isPurchasedPart({ isStandardContent: true })).toBe(true);
        expect(isPurchasedPart({ markedStandard: true, isStandardContent: true })).toBe(true);
        expect(isPurchasedPart({ markedStandard: true, partType: "regular" })).toBe(false);
        expect(isPurchasedPart({ vendor: "WCP" } as never)).toBe(false);
        expect(isBoughtAssembly({ partType: "standard" })).toBe(true);
        expect(isBoughtAssembly({ markedStandard: true })).toBe(true);
    });
});
