import { describe, expect, it, vi } from "vitest";

// Telemetry (reached through the imports) listens for the page closing: give it a stand-in.
(globalThis as { addEventListener?: unknown }).addEventListener ??= () => {};
vi.mock("../../../../../shared/util/api/ApiService", () => ({ fetchFromApi: vi.fn(), authHeader: () => ({}), setAuthHooks: () => {} }));
const { resolvePartRow } = await import("../../../../../extension/panel/bom/load/treeLoader");
const { parseOnshapeBomTable } = await import("../../../../../extension/panel/bom/load/onshapeBom");
const { findWorkOrderProblems } = await import("../../../../../extension/panel/bom/problems/workOrderProblems");
import type { OnshapeBomTable } from "../../../../../extension/panel/bom/load/onshapeBom";
import type { PartModel } from "../../../../../shared/util/misc/models";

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

/** A made part named `name` with Onshape Part number `partNumber`, at Onshape part id `partId`. */
function madePart(name: string, partNumber: string, partId = "JHD") {
  const table = {
    id: "bom",
    name: "BOM of Gripper",
    headers: [],
    items: [{ item: "1", name, partNumber, itemSource: { ...source, partId } }],
  } as unknown as OnshapeBomTable;
  return parseOnshapeBomTable(table)[0];
}

describe("a made part's record is found by its catalog number (2026-12-05)", () => {
  const keyOf = (partId: string) => `${source.documentId}_${source.wvmType}_${source.wvmId}_${source.elementId}_${partId}`;

  it("asks by the Onshape part number, else a number at the start of the name", async () => {
    const asked: (string | undefined)[] = [];
    const src = { ...sources(null), dbPart: async (_k: unknown, _p: string, n?: string) => (asked.push(n), Promise.reject({ statusCode: 404 })) };
    await resolvePartRow(null, madePart("Finger", "2714-0001"), null, src);
    await resolvePartRow(null, madePart("2714-0002 Finger", ""), null, src);
    await resolvePartRow(null, madePart("Finger", ""), null, src);
    expect(asked).toEqual(["2714-0001", "2714-0002", undefined]);
  });

  it("an edited number (lookupNumbers) wins over Onshape's", async () => {
    const asked: (string | undefined)[] = [];
    const src = { ...sources(null), dbPart: async (_k: unknown, _p: string, n?: string) => (asked.push(n), Promise.reject({ statusCode: 404 })) };
    await resolvePartRow(null, madePart("Finger", "2714-0001", "NEW"), null, src, new Map([[keyOf("NEW"), "2714-0009"]]));
    expect(asked).toEqual(["2714-0009"]);
  });

  it("a record saved under another Onshape key: the row keeps its own id and links to the record", async () => {
    const saved = { id: keyOf("OLD"), onshapeID: { documentID: source.documentId, wvmType: "w", wvmID: source.wvmId, elementID: source.elementId, partID: "OLD" } };
    const row = await resolvePartRow(null, madePart("Finger", "2714-0001", "NEW"), null, sources(saved as Partial<PartModel>));
    expect(row.id).toBe(keyOf("NEW"));
    expect(row.recordId).toBe(keyOf("OLD"));
    expect(row.recordKey).toBe(keyOf("OLD"));
    expect(row.source).toBe("db");
  });

  it("its own record: no link, and saved under its own key", async () => {
    const own = { id: keyOf("JHD"), onshapeID: { documentID: source.documentId, wvmType: "w", wvmID: source.wvmId, elementID: source.elementId, partID: "JHD" } };
    const row = await resolvePartRow(null, madePart("Finger", "2714-0001"), null, sources(own as Partial<PartModel>));
    expect(row.recordId).toBeUndefined();
    expect(row.recordKey).toBe(row.id);
  });
});
