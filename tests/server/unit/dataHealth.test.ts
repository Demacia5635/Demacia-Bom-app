/**
 * GET /db/health's problems (findProblems): each one carries a language-free
 * textKey and vars next to its English message, for the website to translate;
 * and a sub-assembly marked standard (linked in its parents' parts, as the
 * extension saves it) isn't checked as a top assembly.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";

vi.setConfig({ hookTimeout: 120_000 });

const D = "0123456789abcdef01234567";
const E = "fedcba9876543210fedcba98";
const W1 = "111111111111111111111111";
const V2 = "222222222222222222222222";

const boms = [
    {
        id: "top", name: "Robot", catalogNumber: "2603-1000", createdAt: "2026-01-01",
        parts: [{ partID: "p1" }, { partID: "ghost" }, { partID: "bought" }],
        subAssemblies: [{ bomID: "s1" }, { bomID: "s2" }],
    },
    { id: "s1", name: "Arm", catalogNumber: "", parts: [], subAssemblies: [] },
    { id: "s2", name: "Arm", catalogNumber: "", parts: [], subAssemblies: [] },
    // Bought whole, linked as a part (and saved as a part record with the same id).
    { id: "bought", name: "Sport Gearbox (AM)", catalogNumber: "", markedStandard: true, partType: "purchased", parts: [], subAssemblies: [] },
    { id: "x1", name: "Spare A", catalogNumber: "2603-2000", parts: [], subAssemblies: [] },
    { id: "x2", name: "Spare B", catalogNumber: "2603-2000", parts: [], subAssemblies: [] },
    { id: `${D}_w_${W1}_${E}_b1`, name: "Intake", catalogNumber: "2603-3000", parts: [], subAssemblies: [] },
    { id: `${D}_v_${V2}_${E}_b1`, name: "Intake", catalogNumber: "2603-4000", parts: [], subAssemblies: [] },
];
const parts = [
    { id: "p1", name: "Plate", catalogNumber: "abc", material: "Aluminium", engineer: "Dana", avatarID: "img" },
    { id: "bought", name: "Sport Gearbox (AM)", catalogNumber: "", isStandardContent: true, markedStandard: true, partType: "purchased" },
];

type Problems = ReturnType<typeof import("../../../server/controllers/admin/dataHealth").findProblems>;
let problems: Problems = [];
const byCode = (code: string) => problems.filter((p) => p.code === code);

beforeAll(async () => {
    // config.ts reads it when it loads (the controller imports the Drive client).
    process.env.CLIENT_SECRET ||= "test-client-secret";
    const { findProblems } = await import("../../../server/controllers/admin/dataHealth");
    problems = findProblems(boms, parts);
});

describe("findProblems textKey / vars", () => {
    it("every problem has a textKey and vars", () => {
        for (const p of problems) {
            expect(typeof p.textKey).toBe("string");
            expect(p.vars).toBeTypeOf("object");
        }
    });

    it("catalog-number problems: catalog.<code> and the check's own vars", () => {
        const p = byCode("CATALOG_NUMBER_INVALID").find((x) => x.records[0].id === "p1");
        expect(p).toMatchObject({ textKey: "catalog.notNumber", vars: { number: "abc" } });
    });

    it("duplicate catalog number: catalogNumber and count", () => {
        expect(byCode("CATALOG_NUMBER_DUPLICATE")[0]).toMatchObject({
            textKey: "CATALOG_NUMBER_DUPLICATE", vars: { catalogNumber: "2603-2000", count: "2" },
        });
    });

    it("duplicate name: count, parent and name", () => {
        expect(byCode("ASSEMBLY_NAME_DUPLICATE")[0]).toMatchObject({
            textKey: "ASSEMBLY_NAME_DUPLICATE", vars: { count: "2", parent: "Robot", name: "Arm" },
        });
    });

    it("several workspaces: the sources' kinds and short IDs, as in the message", () => {
        const p = byCode("ASSEMBLY_IN_TWO_WORKSPACES")[0];
        expect(p).toMatchObject({
            textKey: "ASSEMBLY_IN_TWO_WORKSPACES",
            vars: { count: "2", sourceKinds: "workspace|version", sourceIDs: "111111|222222" },
        });
        expect(p.message).toBe("Saved from 2 sources: workspace 111111, version 222222.");
    });

    it("other codes: the code and no vars", () => {
        expect(byCode("PART_MISSING")[0]).toMatchObject({ textKey: "PART_MISSING", vars: {} });
    });
});

describe("bought sub-assemblies", () => {
    it("one linked as a part isn't checked as a top assembly", () => {
        expect(problems.some((p) => p.code === "CATALOG_NUMBER_INVALID" && p.records[0].id === "bought")).toBe(false);
    });
});
