import { describe, expect, it, vi } from "vitest";

// Telemetry (reached through the imports) listens for the page closing: give it a stand-in.
(globalThis as { addEventListener?: unknown }).addEventListener ??= () => {};
vi.mock("../../../../../shared/util/api/ApiService", () => ({ fetchFromApi: vi.fn(), authHeader: () => ({}), setAuthHooks: () => {}, ApiRequestError: class extends Error {} }));
const { assemblyNameOf, withTopPartNumber } = await import("../../../../../extension/panel/bom/load/treeLoader");
const { testRow } = await import("../rows/testRows");
const { catalogNumberInName } = await import("../../../../../extension/panel/bom/rows/rowRules");
const { findWorkOrderProblems, TOP_ASSEMBLY_ID } = await import("../../../../../extension/panel/bom/problems/workOrderProblems");

// "BOM : 2603-1000" with an empty Part number showed "This assembly has no catalog number" (the user's report, 2026-12-23).
const name = (n: string) => assemblyNameOf({ name: n });

describe("the assembly's name from its Onshape BOM name", () => {
  it("drops the BOM label, however it's written", () => {
    expect(name("BOM of Robot")).toBe("Robot");
    expect(name("BOM : 2603-1000")).toBe("2603-1000");
    expect(name("BOM: 2603-1000")).toBe("2603-1000");
    expect(name("BOM - Climber")).toBe("Climber");
    expect(name("bom – Climber")).toBe("Climber");
  });

  it("leaves names that only start with the letters BOM", () => {
    expect(name("BOMBA arm")).toBe("BOMBA arm");
    expect(name("BOM")).toBe("BOM");
    expect(name("")).toBe("");
  });

  it("a top named 2603-1000 with no Part number gets 2603-1000: no missing-number problem", () => {
    const top = name("BOM : 2603-1000");
    const number = catalogNumberInName(top) ?? "";
    expect(number).toBe("2603-1000");
    expect(findWorkOrderProblems([], { name: top, number }, "Dana").get(TOP_ASSEMBLY_ID)?.get("catalogNumber")).toBeUndefined();
  });
});

describe("the top assembly's Part number (not in its own BOM: read from its properties)", () => {
  const bom = { id: "t", name: "BOM : 2603-1000", headers: [], items: [] };
  const props = (value: unknown) => async () => ({ properties: [{ propertyId: "57f3fb8efa3416c06701d60d", name: "Name", value: "2603-1000" }, { propertyId: "57f3fb8efa3416c06701d60f", name: "Part number", value }] });

  it("filled from the properties when the BOM has none", async () => {
    expect((await withTopPartNumber(bom, props(" 2603-1000 "))).partNumber).toBe("2603-1000");
  });

  it("the BOM's own, when it has one, without reading anything", async () => {
    let read = 0;
    const out = await withTopPartNumber({ ...bom, partNumber: "2603-2000" }, async () => (read++, { properties: [] }));
    expect([out.partNumber, read]).toEqual(["2603-2000", 0]);
  });

  it("left as it is when the property is empty or the read fails", async () => {
    expect((await withTopPartNumber(bom, props(""))).partNumber).toBeUndefined();
    expect(await withTopPartNumber(bom, async () => Promise.reject(new Error("offline")))).toEqual(bom);
  });
});

describe("project-wide parts (AABB-0001…0009) inside a sub-assembly: no problem (the user's screenshot, 2026-12-23)", () => {
  it("2603-0001 and 2603-0002 under 2603-1100", () => {
    const rows = [
      testRow({ id: "frame", name: "2603-1100 - Frame Subassembly", isAssembly: true, catalogNumber: "2603-1100", material: "-" }),
      testRow({ id: "a", parentId: "frame", catalogNumber: "2603-0001", material: "Aluminum", engineer: "Dana" }),
      testRow({ id: "b", parentId: "frame", catalogNumber: "2603-0002", material: "Aluminum", engineer: "Dana" }),
    ];
    const problems = findWorkOrderProblems(rows, { name: "2603-1000", number: "2603-1000" }, "Dana");
    expect(problems.get("a")?.get("catalogNumber")).toBeUndefined();
    expect(problems.get("b")?.get("catalogNumber")).toBeUndefined();
  });
});
