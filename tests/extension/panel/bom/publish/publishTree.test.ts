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
};
vi.mock("../../../../../extension/panel/bom/api/bomApi", () => api);
vi.mock("../../../../../extension/panel/bom/load/geometryHash", () => ({ readGeometryHash: async () => "abc", documentMicroversionReader: () => async () => ({ wvmType: "m", wvmID: "mv" }) }));
vi.mock("../../../../../extension/panel/bom/load/partSize", () => ({ readPartSize: async () => "10 × 10 × 10 mm", needsSize: () => true, isSavedSizeStale: () => false }));
vi.mock("../../../../../shared/util/api/ApiService", () => ({ fetchFromApi: vi.fn() }));

// Telemetry (reached through the imports) listens for the page closing: give it a stand-in.
(globalThis as { addEventListener?: unknown }).addEventListener ??= () => {};
const { prepareRow, isPublishStopped } = await import("../../../../../extension/panel/bom/publish/publishTree");
const { retrackRow, withChangeTracking } = await import("../../../../../extension/panel/bom/rows/rowRules");
const { testRow } = await import("../rows/testRows");
import type AssemblyBomRow from "../../../../../extension/panel/bom/models/assemblyBomRow";
import type { PublishRowContext } from "../../../../../extension/panel/bom/publish/publishTree";

const progress = { step: () => {}, current: () => "" };

function context(rows: AssemblyBomRow[], stopped = false): PublishRowContext {
  return {
    rows,
    versions: { byRow: new Map(rows.map((r) => [r.id, "v2"])), tree: "t2" },
    defaultEngineer: "",
    onshapeUrlOf: () => "https://cad.onshape.com/x",
    linksOf: () => ({ parts: [], subAssemblies: [] }),
    problems: [],
    unsavedEdits: new Set(),
    rowUpdates: new Map(),
    geometryAt: async () => ({ wvmType: "m", wvmID: "mv" }),
    staging: "11111111-2222-3333-4444-555555555555",
    stopped: () => stopped,
  };
}

/** A saved part with old files, edited here (its name). */
const part = () =>
  retrackRow({
    ...withChangeTracking(
      testRow({ id: "p", source: "db", name: "Plate", wantStl: true, saved: { avatarID: "old-img", stlLink: "old-stl", filesModelVersion: "v1|" } }),
      null
    ),
    name: "Plate v2",
  });

describe("publish in two phases", () => {
  beforeEach(() => {
    Object.values(api).forEach((f) => f.mockReset());
    api.syncPartFilesToDrive.mockResolvedValue({ avatarID: "new-img", stlLink: "new-stl", parasolidLink: null, failures: [] });
    api.upsertPartById.mockResolvedValue({ revision: 2, updatedAt: "2026-11-30T10:00:00Z" });
  });

  it("plans the bar's steps: export and upload per file, then size and shape", async () => {
    const row = part();
    const planned: number[] = [];
    let stepsDone = 0;
    await prepareRow(row, { ...progress, plan: (n) => planned.push(n), stepDone: () => (stepsDone += 1) }, context([row]));
    // Thumbnail and STL (2 steps each), size, shape. The stand-in sync reports no file steps.
    expect(planned).toEqual([6]);
    expect(stepsDone).toBe(2);
    expect(api.syncPartFilesToDrive).toHaveBeenCalledWith(expect.anything(), "JHD", "Plate v2", expect.objectContaining({ onStepDone: expect.any(Function) }));
  });

  it("prepare stages the new files and saves nothing; commit writes Onshape and the record", async () => {
    const row = part();
    const ctx = context([row]);
    const prepared = await prepareRow(row, progress, ctx);

    expect(api.syncPartFilesToDrive).toHaveBeenCalledWith(expect.anything(), "JHD", "Plate v2", expect.objectContaining({ staging: ctx.staging }));
    expect(api.upsertPartById).not.toHaveBeenCalled();
    expect(api.updateOnshapePartMetadata).not.toHaveBeenCalled();
    expect(api.deleteDriveFile).not.toHaveBeenCalled();
    expect(prepared.uploaded).toEqual(["new-img", "new-stl"]);
    expect(prepared.toDelete.sort()).toEqual(["old-img", "old-stl"]);

    await prepared.commit(progress);
    expect(api.updateOnshapePartMetadata).toHaveBeenCalledWith(expect.anything(), "JHD", { name: "Plate v2" });
    expect(api.upsertPartById).toHaveBeenCalledWith("p", expect.objectContaining({ avatarID: "new-img", stlLink: "new-stl", geometryHash: "abc" }));
    // Onshape's raw part ID, and which size it is ("" for an unconfigured part).
    expect(api.upsertPartById.mock.calls[0][1].onshapeID).toMatchObject({ partID: "JHD", configuration: "" });
    // The old files are trashed by the page once everything is saved, not here.
    expect(api.deleteDriveFile).not.toHaveBeenCalled();
  });

  it("the engineer is saved to the database but never written to Onshape", async () => {
    const row = retrackRow({ ...part(), engineer: "Dana" });
    const prepared = await prepareRow(row, progress, context([row]));
    await prepared.commit(progress);
    expect(api.updateOnshapePartMetadata).toHaveBeenCalledWith(expect.anything(), "JHD", { name: "Plate v2" });
    expect(api.upsertPartById).toHaveBeenCalledWith("p", expect.objectContaining({ engineer: "Dana" }));
  });

  it("an item not in the database yet gets the Default engineer (the Onshape user's name)", async () => {
    const row = withChangeTracking(testRow({ id: "n", source: "onshape-only", name: "New plate", engineer: "" }), null);
    const ctx = { ...context([row]), defaultEngineer: "Eyal Edward Bar" };
    const prepared = await prepareRow(row, progress, ctx);
    await prepared.commit(progress);
    expect(api.upsertPartById).toHaveBeenCalledWith("n", expect.objectContaining({ engineer: "Eyal Edward Bar" }));
    expect(api.updateOnshapePartMetadata).not.toHaveBeenCalled();
  });

  it("stopping before an item starts uploads nothing", async () => {
    const row = part();
    await expect(prepareRow(row, progress, context([row], true))).rejects.toSatisfy(isPublishStopped);
    expect(api.syncPartFilesToDrive).not.toHaveBeenCalled();
    expect(api.upsertPartById).not.toHaveBeenCalled();
  });

  it("a file that couldn't be made is a warning: the part is saved without it, and exported again next time", async () => {
    api.syncPartFilesToDrive.mockResolvedValue({ avatarID: "new-img", stlLink: null, parasolidLink: null, failures: ['STL of "Plate v2": 429'] });
    const row = part();
    const ctx = context([row]);
    const prepared = await prepareRow(row, progress, ctx);
    expect(ctx.problems).toEqual(['STL of "Plate v2": 429']);
    expect(prepared.uploaded).toEqual(["new-img"]);
    await prepared.commit(progress);
    // Saved, with the new thumbnail and the old STL, and no files version: the next publish exports again.
    expect(api.upsertPartById).toHaveBeenCalledWith(
      "p",
      expect.objectContaining({ avatarID: "new-img", stlLink: "old-stl", filesModelVersion: "" })
    );
  });

  it("an assembly's picture is staged too, its record saved only on commit", async () => {
    api.syncBomThumbnailToDrive.mockResolvedValue("new-asm-img");
    api.upsertBomById.mockResolvedValue({ updatedAt: "2026-11-30T10:00:00Z" });
    const asm = withChangeTracking(testRow({ id: "a", isAssembly: true, source: "db", saved: { avatarID: "old-asm-img", filesModelVersion: "t1" } }), null);
    const ctx = context([asm]);
    const prepared = await prepareRow(asm, progress, ctx);
    expect(api.syncBomThumbnailToDrive).toHaveBeenCalledWith(expect.anything(), asm.name, ctx.staging);
    expect(api.upsertBomById).not.toHaveBeenCalled();
    expect(prepared.uploaded).toEqual(["new-asm-img"]);
    await prepared.commit(progress);
    expect(api.upsertBomById).toHaveBeenCalledWith("a", expect.objectContaining({ avatarID: "new-asm-img", published: true }));
  });

  it("keeps a bought part's saved thumbnail unless it now comes from another fixed version", async () => {
    const screw = (savedVersion: string) =>
      withChangeTracking(testRow({ id: "s", isStandardContent: true, name: "Screw", saved: { avatarID: "old-img", filesModelVersion: savedVersion } }), null);
    const versions = (v: string | null) => ({ byRow: new Map([["s", v]]), tree: null });
    // Same library version, an unknown one, or a workspace marker that moved: kept.
    for (const [saved, now] of [["v:lib1|", "v:lib1"], ["v:lib1|", null], ["wsmarker1|", "wsmarker2"]] as const) {
      api.syncPartFilesToDrive.mockClear();
      const row = screw(saved);
      await (await prepareRow(row, progress, { ...context([row]), versions: versions(now) })).commit(progress);
      expect(api.syncPartFilesToDrive).not.toHaveBeenCalled();
      expect(api.upsertPartById).toHaveBeenLastCalledWith("s", expect.objectContaining({ avatarID: "old-img" }));
    }
    // Another library version: made again.
    const moved = screw("v:lib1|");
    await (await prepareRow(moved, progress, { ...context([moved]), versions: versions("v:lib2") })).commit(progress);
    expect(api.syncPartFilesToDrive).toHaveBeenCalledWith(expect.anything(), expect.anything(), "Screw", expect.objectContaining({ only: ["thumbnail"] }));
    // None saved yet: made.
    api.syncPartFilesToDrive.mockClear();
    const fresh = withChangeTracking(testRow({ id: "s", isStandardContent: true, name: "Screw" }), null);
    await (await prepareRow(fresh, progress, { ...context([fresh]), versions: versions("v:lib1") })).commit(progress);
    expect(api.syncPartFilesToDrive).toHaveBeenCalledTimes(1);
  });

  it("sends the Part type (#44): the pick, Standard for Standard Content; a bought kit on both its records", async () => {
    const regular = part();
    await (await prepareRow(regular, progress, context([regular]))).commit(progress);
    expect(api.upsertPartById).toHaveBeenLastCalledWith("p", expect.objectContaining({ partType: "regular" }));

    const purchased = retrackRow({ ...part(), partType: "purchased" });
    await (await prepareRow(purchased, progress, context([purchased]))).commit(progress);
    expect(api.upsertPartById).toHaveBeenLastCalledWith("p", expect.objectContaining({ partType: "purchased", isStandardContent: true, markedStandard: true, stlLink: "" }));

    const screw = withChangeTracking(testRow({ id: "s", isStandardContent: true, name: "Screw" }), null);
    await (await prepareRow(screw, progress, context([screw]))).commit(progress);
    expect(api.upsertPartById).toHaveBeenLastCalledWith("s", expect.objectContaining({ partType: "standard", markedStandard: false }));

    // A "-Mirrored" copy marked on load is saved as Standard (the server read its old tick as Purchased).
    const mirrored = retrackRow({ ...part(), name: "Bearing-Mirrored", partType: "standard", partTypeFromMirror: true });
    await (await prepareRow(mirrored, progress, context([mirrored]))).commit(progress);
    expect(api.upsertPartById).toHaveBeenLastCalledWith("p", expect.objectContaining({ partType: "standard" }));

    api.upsertBomById.mockResolvedValue({ updatedAt: "2026-11-30T10:00:00Z" });
    const kit = withChangeTracking(testRow({ id: "k", isAssembly: true, source: "db", partType: "purchased", saved: { avatarID: "img", filesModelVersion: "t2" } }), null);
    await (await prepareRow(kit, progress, context([kit]))).commit(progress);
    expect(api.upsertBomById).toHaveBeenLastCalledWith("k", expect.objectContaining({ partType: "purchased", published: true }));
    expect(api.upsertPartById).toHaveBeenLastCalledWith("k", expect.objectContaining({ partType: "purchased" }));
  });

  it("a sub-assembly saved as bought and Regular now: saved Regular, its part record never deleted (its price and comments stay)", async () => {
    const { fetchFromApi } = await import("../../../../../shared/util/api/ApiService");
    vi.mocked(fetchFromApi).mockResolvedValue(undefined as never);
    api.upsertBomById.mockResolvedValue({ updatedAt: "2026-11-30T10:00:00Z" });
    const asm = withChangeTracking(testRow({ id: "a", isAssembly: true, source: "db", partType: "regular", saved: { avatarID: "img", filesModelVersion: "t2" } }), null);
    await (await prepareRow(asm, progress, context([asm]))).commit(progress);
    expect(api.upsertBomById).toHaveBeenLastCalledWith("a", expect.objectContaining({ partType: "regular" }));
    expect(fetchFromApi).not.toHaveBeenCalled();
    expect(api.upsertPartById).not.toHaveBeenCalled();
  });

  it("a part found by catalog number saves to that record, under this copy's Onshape key (2026-12-05)", async () => {
    const row = { ...part(), recordId: "rec-old" };
    const prepared = await prepareRow(row, progress, context([row]));
    await prepared.commit(progress);
    expect(api.upsertPartById).toHaveBeenCalledWith("rec-old", expect.objectContaining({ id: "rec-old", onshapeID: expect.objectContaining({ partID: "JHD" }) }));
  });
});
