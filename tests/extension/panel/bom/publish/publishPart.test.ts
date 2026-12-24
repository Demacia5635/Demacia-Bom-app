import { beforeEach, describe, expect, it, vi } from "vitest";

// Everything that would reach Onshape, Drive or the server is a stand-in.
const api = {
  syncPartFilesToDrive: vi.fn(),
  syncBomThumbnailToDrive: vi.fn(),
  upsertPartById: vi.fn(),
  upsertBomById: vi.fn(),
  updateOnshapePartMetadata: vi.fn(),
  updateOnshapeBomMetadata: vi.fn(),
  deleteDriveFile: vi.fn(),
  getPartsByIds: vi.fn(),
  newPublishId: () => "11111111-2222-3333-4444-555555555555",
  finishStaging: vi.fn(),
  abortStaging: vi.fn(),
};
vi.mock("../../../../../extension/panel/bom/api/bomApi", async (real) => ({ ...(await real<object>()), ...api }));
vi.mock("../../../../../extension/panel/bom/load/geometryHash", () => ({ readGeometryHash: async () => "abc", documentMicroversionReader: () => async () => ({ wvmType: "m", wvmID: "mv" }) }));
vi.mock("../../../../../extension/panel/bom/load/partSize", () => ({ readPartSize: async () => "10 × 10 × 10 mm", needsSize: () => true, isSavedSizeStale: () => false, SIZE_CONCURRENCY: 2 }));
vi.mock("../../../../../extension/panel/bom/load/modelVersions", async (real) => ({
  ...(await real<object>()),
  computeModelVersions: async (rows: { id: string }[]) => ({ byRow: new Map(rows.map((r) => [r.id, "v2"])), tree: null }),
}));
vi.mock("../../../../../shared/util/api/ApiService", async (real) => ({ ...(await real<object>()), fetchFromApi: vi.fn() }));

(globalThis as { addEventListener?: unknown }).addEventListener ??= () => {};
const { publishPart, PublishPartError } = await import("../../../../../extension/panel/bom/publish/publishPart");
const { retrackRow, withChangeTracking } = await import("../../../../../extension/panel/bom/rows/rowRules");
const { testRow } = await import("../rows/testRows");
const { STL_UNITS } = await import("../../../../../extension/panel/bom/publish/stlUnits");

/** A saved part, its name and engineer edited here. */
const edited = (fields = {}) =>
  retrackRow({
    ...withChangeTracking(
      testRow({ id: "p", source: "db", name: "Plate", catalogNumber: "2603-1101", mass: 0.1, wantStl: true, saved: { avatarID: "old-img", stlLink: "old-stl", filesModelVersion: "v1|" } }),
      null
    ),
    name: "Plate v2",
    engineer: "Dana",
    ...fields,
  });
const opts = { server: "https://cad.onshape.com", defaultEngineer: "Me" };

describe("publishing one part of a Part Studio", () => {
  beforeEach(() => {
    Object.values(api).forEach((f) => (vi.isMockFunction(f) ? f.mockReset() : null));
    api.syncPartFilesToDrive.mockResolvedValue({ avatarID: "new-img", stlLink: "new-stl", parasolidLink: null, failures: [] });
    api.upsertPartById.mockResolvedValue({ revision: 2, updatedAt: "2026-12-06T10:00:00Z" });
    api.getPartsByIds.mockResolvedValue([]);
    api.finishStaging.mockResolvedValue({});
    api.abortStaging.mockResolvedValue({});
  });

  it("writes only the edited Onshape fields, saves the record with Onshape's mass, and finishes the staging", async () => {
    const result = await publishPart(edited(), opts);
    expect(api.updateOnshapePartMetadata).toHaveBeenCalledTimes(1);
    expect(api.updateOnshapePartMetadata).toHaveBeenCalledWith(expect.anything(), "JHD", { name: "Plate v2" });
    expect(api.upsertPartById).toHaveBeenCalledWith("p", expect.objectContaining({ name: "Plate v2", engineer: "Dana", mass: 0.1, stlLink: "new-stl" }));
    expect(api.upsertBomById).not.toHaveBeenCalled();
    expect(api.finishStaging).toHaveBeenCalled();
    expect(result.row.modified).toEqual([]);
    expect(result.row.source).toBe("db");
  });

  it("keeps the saved files when the Part Studio changed but this part's shape didn't", async () => {
    // Saved from model v1 with shape "abc"; now v2, and the shape read is still "abc".
    const row = edited();
    await publishPart({ ...row, saved: { ...row.saved, stlUnits: STL_UNITS, geometryHash: "abc" } }, opts);
    expect(api.syncPartFilesToDrive).not.toHaveBeenCalled();
    expect(api.upsertPartById).toHaveBeenCalledWith("p", expect.objectContaining({ avatarID: "old-img", stlLink: "old-stl", filesModelVersion: "v2|", geometryHash: "abc" }));
  });

  it("exports again when the part's shape changed", async () => {
    const row = edited();
    await publishPart({ ...row, saved: { ...row.saved, geometryHash: "older" } }, opts);
    expect(api.syncPartFilesToDrive).toHaveBeenCalledWith(expect.anything(), "JHD", expect.anything(), expect.objectContaining({ only: ["thumbnail", "stl"] }));
    expect(api.upsertPartById).toHaveBeenCalledWith("p", expect.objectContaining({ avatarID: "new-img", stlLink: "new-stl", geometryHash: "abc" }));
  });

  it("an unknown mass isn't sent (the saved one stays)", async () => {
    await publishPart(edited({ mass: 0, massUnknown: true }), opts);
    expect(api.upsertPartById.mock.calls[0][1]).not.toHaveProperty("mass");
  });

  it("stops when someone published it after it was loaded, saving nothing", async () => {
    api.getPartsByIds.mockResolvedValue([{ updatedAt: "2026-12-06T11:00:00Z" }]);
    await expect(publishPart(edited({ dbUpdatedAt: "2026-12-01T00:00:00.000Z" }), opts)).rejects.toBeInstanceOf(PublishPartError);
    expect(api.upsertPartById).not.toHaveBeenCalled();
    expect(api.updateOnshapePartMetadata).not.toHaveBeenCalled();
  });

  it("a failed save aborts the staged files and says where it failed", async () => {
    api.upsertPartById.mockRejectedValue(new Error("boom"));
    await expect(publishPart(edited(), opts)).rejects.toThrow(/wasn't published: it failed while saving its data/);
    expect(api.abortStaging).toHaveBeenCalled();
  });

  it("names this view's Refresh button, not the BOM's Refresh BOM", async () => {
    api.upsertPartById.mockRejectedValue({ source: "onshape", onshapeStatus: 404, message: "gone" });
    const err = (await publishPart(edited(), opts).catch((e) => e)) as Error;
    expect(err.message).toMatch(/Press Refresh,/);
    expect(err.message).not.toMatch(/Refresh BOM/);

    api.upsertPartById.mockRejectedValue({ source: "onshape", onshapeStatus: 0, message: "offline" });
    const retry = (await publishPart(edited(), opts).catch((e) => e)) as Error;
    expect(retry.message).toMatch(/publish it again to retry\./);
    expect(retry.message).not.toMatch(/Publish BOM/);
  });
});

describe("STLs made before the millimetre fix are made again", () => {
  /** A saved part whose model hasn't changed since its files were made (v2). */
  const unchanged = (saved: Record<string, string>, fields = {}) =>
    withChangeTracking(
      testRow({ id: "p", source: "db", name: "Plate", catalogNumber: "2603-1101", mass: 0.1, wantStl: true, saved: { avatarID: "img", filesModelVersion: "v2|", ...saved }, ...fields }),
      null
    );
  const exported = () => (api.syncPartFilesToDrive.mock.calls[0]?.[3]?.only ?? []) as string[];
  const sent = () => api.upsertPartById.mock.calls[0][1] as { stlLink?: string; stlUnits?: string };

  beforeEach(() => {
    Object.values(api).forEach((f) => (vi.isMockFunction(f) ? f.mockReset() : null));
    api.syncPartFilesToDrive.mockResolvedValue({ avatarID: null, stlLink: "new-stl", parasolidLink: null, failures: [] });
    api.upsertPartById.mockResolvedValue({ revision: 2, updatedAt: "2026-12-06T10:00:00Z" });
    api.getPartsByIds.mockResolvedValue([]);
    api.finishStaging.mockResolvedValue({});
  });

  it("no marker (metres, before the fix): exported again although the model is unchanged, and saved as mm", async () => {
    const result = await publishPart(unchanged({ stlLink: "old-stl" }), opts);
    expect(exported()).toEqual(["stl"]);
    expect(sent()).toMatchObject({ stlLink: "new-stl", stlUnits: "mm" });
    expect(result.row.saved?.stlUnits).toBe("mm");
  });

  it("marked mm: kept as it is, and the marker is sent with it", async () => {
    await publishPart(unchanged({ stlLink: "mm-stl", stlUnits: "mm" }), opts);
    expect(api.syncPartFilesToDrive).not.toHaveBeenCalled();
    expect(sent()).toMatchObject({ stlLink: "mm-stl", stlUnits: "mm" });
  });

  it("a failed export keeps the old metre STL unmarked", async () => {
    api.syncPartFilesToDrive.mockResolvedValue({ avatarID: null, stlLink: null, parasolidLink: null, failures: ["STL of Plate: boom"] });
    await publishPart(unchanged({ stlLink: "old-stl" }), opts);
    expect(sent()).toMatchObject({ stlLink: "old-stl", stlUnits: "" });
  });

  it("no STL wanted: no marker", async () => {
    await publishPart(unchanged({ stlLink: "old-stl" }, { wantStl: false }), opts);
    expect(sent()).toMatchObject({ stlLink: "", stlUnits: "" });
  });
});
