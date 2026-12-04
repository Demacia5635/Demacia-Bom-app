import { describe, expect, it, vi } from "vitest";

// Telemetry (reached through the imports) listens for the page closing: give it a stand-in.
(globalThis as { addEventListener?: unknown }).addEventListener ??= () => {};
vi.mock("../util/ApiService", () => ({ fetchFromApi: vi.fn(), authHeader: () => ({}), setAuthHooks: () => {} }));
const { resolvePartRow } = await import("./treeLoader");
const { parseOnshapeBomTable } = await import("./OnshapeBom");
const { findWorkOrderProblems } = await import("./workOrderProblems");
import type { OnshapeBomTable } from "./OnshapeBom";
import type { PartModel } from "../util/Models";

const source = { documentId: "d".repeat(24), elementId: "e".repeat(24), wvmId: "w".repeat(24), wvmType: "w", partId: "JHD" };

/** A part line of a BOM whose template has Onshape's Engineer column, holding `onshapeEngineer`. */
function bomLine(onshapeEngineer: string) {
  const table = {
    id: "bom",
    name: "BOM of Gripper",
    headers: [{ name: "Engineer", propertyName: "eng", visible: true, propertyId: "57f3fb8efa3416c06701d619" }],
    items: [{ item: "1", name: "Finger", eng: onshapeEngineer, itemSource: source }],
  } as unknown as OnshapeBomTable;
  return parseOnshapeBomTable(table)[0];
}

const sources = (record: Partial<PartModel> | null) => ({
  onshapeBom: async () => {
    throw new Error("not used");
  },
  dbBom: async () => {
    throw new Error("not used");
  },
  dbPart: async () => {
    if (!record) throw Object.assign(new Error("not found"), { statusCode: 404 });
    return { name: "Finger", catalogNumber: "2714-0001", engineer: "", ...record } as PartModel;
  },
});

describe("the engineer comes from the database only (2026-12-04)", () => {
  for (const onshapeEngineer of ["", "Someone else"]) {
    it(`Onshape's Engineer "${onshapeEngineer}" + the database's "Dana" → Dana, not edited, no problem`, async () => {
      const row = await resolvePartRow("https://cad.onshape.com", bomLine(onshapeEngineer), null, sources({ engineer: "Dana" }));
      expect(row.engineer).toBe("Dana");
      expect(row.modified ?? []).not.toContain("engineer");
      const problems = findWorkOrderProblems([row], { name: "Gripper", number: "2714-0000" }, "");
      expect(problems.get(row.id)?.has("engineer") ?? false).toBe(false);
    });
  }

  it("an item not in the database has no engineer of its own (the Default engineer fills it on Publish)", async () => {
    const row = await resolvePartRow("https://cad.onshape.com", bomLine("Someone else"), null, sources(null));
    expect(row.engineer).toBe("");
    expect(row.source).toBe("onshape-only");
  });
});
