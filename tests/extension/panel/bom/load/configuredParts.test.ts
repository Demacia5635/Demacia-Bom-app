import { describe, expect, it } from "vitest";

// Every size of a configured part is its own record (2026-12-24): an M5 and an
// M10 nut from one library part used to share one, mixing names, masses and counts.
(globalThis as { addEventListener?: unknown }).addEventListener ??= () => {};
const { configTag, configurationForServer, normalizeConfiguration, partRecordId, recordId } = await import("../../../../../extension/panel/bom/models/onshapeKeys");
const { acceptsRecord } = await import("../../../../../extension/panel/bom/load/partResolver");
const { migrateTo15 } = await import("../../../../../extension/panel/bom/load/treeCache");
const { testRow } = await import("../rows/testRows");

const key = { documentID: "d".repeat(24), wvmType: "v", wvmID: "v".repeat(24), elementID: "e".repeat(24) };
const M5 = "MinorDiameter=0.005 m;Pitch=0.0008 m";
const M10 = "MinorDiameter=0.01 m;Pitch=0.0015 m";
const same = (a?: string, b?: string) => !!a && a === b;

describe("a configured part's record id", () => {
  it("adds the configuration's tag; an unconfigured part keeps its old id", () => {
    expect(partRecordId(key, "JHD", "")).toBe(recordId(key, "JHD"));
    expect(partRecordId(key, "JHD", "default")).toBe(recordId(key, "JHD"));
    expect(partRecordId(key, "JHD", M5)).toBe(recordId(key, "JHD") + configTag(M5));
    expect(partRecordId(key, "JHD", M5)).not.toBe(partRecordId(key, "JHD", M10));
    expect(partRecordId(key, "JHD", M5)).toMatch(/^[A-Za-z0-9_]+$/);
  });
  it("gives the same id for the same configuration however it's written", () => {
    expect(normalizeConfiguration("Pitch=0.0008 m;MinorDiameter=0.005 m")).toBe(M5);
    expect(normalizeConfiguration(" MinorDiameter%3D0.005%20m%3BPitch%3D0.0008%20m ")).toBe(M5);
    expect(normalizeConfiguration("Default")).toBe("");
    expect(normalizeConfiguration(undefined)).toBe("");
    expect(normalizeConfiguration("%E0%A4%A")).toBe("%E0%A4%A"); // not decodable: kept as it is
  });
});

describe("the configuration sent to the server (lookups and saves alike)", () => {
  it("is the normalised text when the server accepts it", () => {
    expect(configurationForServer(M5)).toBe(M5);
    expect(configurationForServer("default")).toBe("");
    expect(configurationForServer("x".repeat(500))).toBe("x".repeat(500));
  });
  it("is '#' + its tag when longer than 500 characters", () => {
    const long = `Size=${"x".repeat(600)}`;
    expect(configurationForServer(long)).toBe(`#${configTag(long)}`);
  });
  it("is '#' + its tag when a control character shows after decoding", () => {
    expect(configurationForServer("Size=M%0A5")).toBe(`#${configTag("Size=M\n5")}`);
    expect(configurationForServer("Size=M%7F5")).toBe(`#${configTag("Size=M\u007f5")}`);
    expect(configurationForServer("Size=M\t5")).toMatch(/^#_c[0-9a-f]{8}$/);
  });
  it("never changes the record id, which comes from the configuration itself", () => {
    expect(partRecordId(key, "JHD", "Size=M%0A5")).toBe(recordId(key, "JHD") + configTag("Size=M\n5"));
  });
});

describe("a record found for a configured part", () => {
  const item = { key: partRecordId(key, "JHD", M5), configuration: M5 };
  it("is its own (same id), one found by its catalog number, or one saved with the same size", () => {
    expect(acceptsRecord({ id: item.key }, item, same)).toBe(true);
    expect(acceptsRecord({ id: "other", catalogNumber: "2714-0001" }, { ...item, catalogNumber: "2714-0001" }, same)).toBe(true);
    expect(acceptsRecord({ id: "other", onshapeID: { ...key, partID: "JHD", configuration: M5 } as never }, item, same)).toBe(true);
  });
  it("is never the record every size shared before, nor another size's", () => {
    expect(acceptsRecord({ id: recordId(key, "JHD"), onshapeID: { ...key, partID: "JHD" } }, item, same)).toBe(false);
    expect(acceptsRecord({ id: "other", onshapeID: { ...key, partID: "JHD", configuration: M10 } as never }, item, same)).toBe(false);
  });
  it("an unconfigured part takes what it always took", () => {
    expect(acceptsRecord({ id: "anything" }, { key: recordId(key, "JHD") }, same)).toBe(true);
  });
});

describe("a saved copy of the tree from before (version 14)", () => {
  it("gives a configured part its size's id, unlinked from the shared record, keeping its edits", () => {
    const old = testRow({
      ...key,
      id: recordId(key, "JHD"),
      entityID: "JHD",
      configuration: M10,
      source: "db",
      recordId: "shared",
      recordKey: "shared-key",
      dbUpdatedAt: "2026-12-20T10:00:00.000Z",
      saved: { avatarID: "shared-img", filesModelVersion: `v:x|${M5}` },
      comments: "spare",
      modified: ["comments"],
    });
    const row = migrateTo15(old);
    expect(row.id).toBe(partRecordId(key, "JHD", M10));
    expect(row).toMatchObject({ source: "onshape-only", saved: {}, comments: "spare", modified: ["comments"] });
    expect(row).not.toHaveProperty("recordId");
    expect(row).not.toHaveProperty("recordKey");
    expect(row).not.toHaveProperty("dbUpdatedAt");
  });
  it("leaves unconfigured parts and sub-assemblies as they were", () => {
    const plain = testRow({ ...key, id: recordId(key, "JHD"), entityID: "JHD" });
    expect(migrateTo15(plain)).toBe(plain);
    const asm = testRow({ ...key, isAssembly: true, configuration: M5 });
    expect(migrateTo15(asm)).toBe(asm);
  });
});
