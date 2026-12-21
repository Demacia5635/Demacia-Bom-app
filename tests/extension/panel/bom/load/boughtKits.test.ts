import { describe, expect, it, vi } from "vitest";

// Telemetry (reached through the imports) listens for the page closing: give it a stand-in.
(globalThis as { addEventListener?: unknown }).addEventListener ??= () => {};
vi.mock("../../../../../shared/util/api/ApiService", () => ({ fetchFromApi: vi.fn(), authHeader: () => ({}), setAuthHooks: () => {} }));
const { expandTree, resolveBomNode, prefetchTree } = await import("../../../../../extension/panel/bom/load/treeLoader");
const { withoutBoughtInsides, markBoughtInsides } = await import("../../../../../extension/panel/bom/rows/rowRules");
const { findWorkOrderProblems } = await import("../../../../../extension/panel/bom/problems/workOrderProblems");
const { configTag } = await import("../../../../../extension/panel/bom/models/onshapeKeys");
const { RECORD_ID } = await import("../../../../../server/lib/onshapeIds");
import type { OnshapeBomTable } from "../../../../../extension/panel/bom/load/onshapeBom";
import type AssemblyBomRow from "../../../../../extension/panel/bom/models/assemblyBomRow";

const D = "d".repeat(24);
const W = "a".repeat(24);
const TOP = "1".repeat(24);
const KIT = "2".repeat(24);
const SLICES = "3".repeat(24);
const MINE = "4".repeat(24);
const at = (elementId: string, more: Record<string, unknown> = {}) => ({ documentId: D, wvmType: "w", wvmId: W, elementId, ...more });

const RATIO_3 = "Ratio=3:1;Output=1/2\" Hex (Bore)";
const RATIO_4 = "Ratio=4:1;Output=1/2\" Hex (Bore)";

/**
 * The top assembly: a REV kit used twice in two configurations, and a made
 * part. The kit (a vendor's: its element has a Vendor) holds slices that
 * depend on the configuration, and a bolt.
 */
const boms: Record<string, (configuration: string) => OnshapeBomTable> = {
  [TOP]: () =>
    ({
      id: "top",
      name: "BOM of Robot",
      items: [
        { item: "1", name: "MAXPlanetary (REV)", partNumber: "REV-25-2109", quantity: 1, itemSource: at(KIT, { configuration: RATIO_3 }) },
        { item: "1.1", name: "slice", itemSource: at(SLICES, { partId: "S3" }) },
        { item: "2", name: "MAXPlanetary (REV)", partNumber: "REV-25-2109", quantity: 1, itemSource: at(KIT, { configuration: RATIO_4 }) },
        { item: "3", name: "Plate", partNumber: "2714-0001", quantity: 1, itemSource: at(MINE, { partId: "P" }) },
      ],
    }) as unknown as OnshapeBomTable,
  [KIT]: (configuration) =>
    ({
      id: "kitbom",
      name: "BOM of MAXPlanetary (REV)",
      bomSource: { element: { vendor: "REV Robotics" } },
      items: [
        { item: "1", name: `MAXPlanetary ${configuration.slice(6, 9)} Slice`, quantity: 1, itemSource: at(SLICES, { partId: configuration.slice(6, 7) }) },
        { item: "2", name: "#10-32 bolt", quantity: 4, itemSource: at(SLICES, { partId: "B" }) },
      ],
    }) as unknown as OnshapeBomTable,
};

function sources() {
  const bomCalls: { elementID: string; configuration: string }[] = [];
  const dbBomCalls: string[] = [];
  const notFound = () => Promise.reject(Object.assign(new Error("not found"), { statusCode: 404 }));
  return {
    bomCalls,
    dbBomCalls,
    src: {
      onshapeBom: async (key: { elementID: string }, _multi?: boolean, configuration = "") => {
        bomCalls.push({ elementID: key.elementID, configuration });
        return boms[key.elementID](configuration);
      },
      dbBom: (_key: unknown, bomID: string) => {
        dbBomCalls.push(bomID);
        // The kit was saved as Purchased (#44: a vendor alone no longer makes it bought).
        return bomID.startsWith("kitbom") ? Promise.resolve({ id: bomID, name: "MAXPlanetary (REV)", partType: "purchased" }) : notFound();
      },
      dbPart: notFound,
    },
  };
}

async function load() {
  const s = sources();
  const key = { documentID: D, wvmType: "w", wvmID: W, elementID: TOP };
  const { node } = await resolveBomNode(null, key, null, "root", undefined, s.src as never);
  const out: AssemblyBomRow[] = [];
  await expandTree(node, true, { server: null, src: s.src as never, rootBomDB: null, visited: new Set(), out }, new Set());
  return { rows: out, ...s };
}

describe("a bought sub-assembly (a vendor's kit) shows its insides in its configuration (2026-12-07)", () => {
  it("each configuration is read with its own configuration, and is its own item with its own contents", async () => {
    const { rows, bomCalls } = await load();
    expect(bomCalls.filter((c) => c.elementID === KIT).map((c) => c.configuration)).toEqual([RATIO_3, RATIO_4]);
    const kits = rows.filter((r) => r.isAssembly);
    expect(kits).toHaveLength(2);
    expect(kits.every((k) => k.partType === "purchased" && k.vendor === "REV Robotics")).toBe(true);
    expect(kits[0].id).not.toBe(kits[1].id);
    expect(kits.map((k) => k.configuration)).toEqual([RATIO_3, RATIO_4]);
    const inside = (kit: AssemblyBomRow) => rows.filter((r) => r.parentId === kit.id).map((r) => r.name);
    expect(inside(kits[0])).toEqual(["MAXPlanetary 3:1 Slice", "#10-32 bolt"]);
    expect(inside(kits[1])).toEqual(["MAXPlanetary 4:1 Slice", "#10-32 bolt"]);
    // The made part stays at the top level, nothing else does.
    expect(rows.filter((r) => r.parentId === null).map((r) => r.name)).toEqual(["MAXPlanetary (REV)", "MAXPlanetary (REV)", "Plate"]);
  });

  it("the record ID carries the configuration in the server's format; none without a configuration", async () => {
    const { rows, dbBomCalls } = await load();
    const kits = rows.filter((r) => r.isAssembly);
    for (const kit of kits) {
      expect(kit.id).toMatch(RECORD_ID);
      expect(kit.entityID).toBe(`kitbom${configTag(kit.configuration)}`);
    }
    expect(configTag("")).toBe("");
    expect(configTag(RATIO_3)).toMatch(/^_c[0-9a-f]{8}$/);
    // The saved record is looked up under that ID.
    expect(dbBomCalls).toContain(`kitbom${configTag(RATIO_3)}`);
    expect(dbBomCalls).toContain("top");
  });

  it("its insides are left out of the checks and of publishing, and locked in the table", async () => {
    const { rows } = await load();
    const made = withoutBoughtInsides(rows);
    expect(made.map((r) => r.name)).toEqual(["MAXPlanetary (REV)", "MAXPlanetary (REV)", "Plate"]);
    // No catalog-number, material or engineer problem for the slices or the bolts.
    const insideIds = new Set(rows.filter((r) => !made.includes(r)).map((r) => r.id));
    // With them, the slices and bolts (no number, material or engineer) would be problems.
    const flagged = (list: AssemblyBomRow[]) => [...findWorkOrderProblems(list, { name: "Robot", number: "2714-0000" }, "Dana").keys()].filter((id) => insideIds.has(id));
    expect(flagged(rows.map((r) => (r.isAssembly ? { ...r, partType: "regular" as const } : r))).length).toBeGreaterThan(0);
    expect(flagged(made)).toEqual([]);
    const shown = markBoughtInsides(rows);
    expect(shown.filter((r) => r.insideBought).map((r) => r.name)).toEqual(["MAXPlanetary 3:1 Slice", "#10-32 bolt", "MAXPlanetary 4:1 Slice", "#10-32 bolt"]);
  });

  it("unmarked, a kit's insides are checked again", async () => {
    const { rows } = await load();
    const unmarked = rows.map((r) => (r.isAssembly ? { ...r, partType: "regular" as const } : r));
    expect(withoutBoughtInsides(unmarked)).toHaveLength(rows.length);
    expect(markBoughtInsides(unmarked).some((r) => r.insideBought)).toBe(false);
  });

  it("an item also used outside a kit stays editable there (only items used only inside are locked)", async () => {
    const { rows } = await load();
    const bolt = rows.find((r) => r.name === "#10-32 bolt")!;
    const withLooseBolt = [...rows, { ...bolt, parentId: null }];
    expect(markBoughtInsides(withLooseBolt).filter((r) => r.id === bolt.id).some((r) => r.insideBought)).toBe(false);
  });

  it("the prefetch reads each configuration's BOM too, and goes inside bought kits", async () => {
    const s = sources();
    await prefetchTree(boms[TOP](""), s.src as never);
    expect(s.bomCalls.map((c) => c.configuration)).toEqual([RATIO_3, RATIO_4]);
  });
});
