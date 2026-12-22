import { describe, expect, it, vi } from "vitest";

// Telemetry (reached through the imports) listens for the page closing: give it a stand-in.
(globalThis as { addEventListener?: unknown }).addEventListener ??= () => {};
vi.mock("../../../../../shared/util/api/ApiService", () => ({ fetchFromApi: vi.fn(), authHeader: () => ({}), setAuthHooks: () => {}, ApiRequestError: class extends Error {} }));
const { assemblyNameOf } = await import("../../../../../extension/panel/bom/load/treeLoader");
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
