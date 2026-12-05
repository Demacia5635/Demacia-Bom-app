import { describe, expect, it, vi } from "vitest";

const onshapeJson = vi.fn();
const getCurrentMicroversion = vi.fn();
vi.mock("../../../../../extension/panel/onshape/onshapeDirect", () => ({
  onshapeJson: (path: string) => onshapeJson(path),
  getCurrentMicroversion: (d: string, w: string) => getCurrentMicroversion(d, w),
}));

const { documentMicroversionReader, geometryFingerprint, geometryHashOf, readGeometryHash } = await import("../../../../../extension/panel/bom/load/geometryHash");
const { testRow } = await import("../rows/testRows");

type P = { x: number; y: number; z: number };
const p = (x: number, y: number, z: number): P => ({ x, y, z });

/**
 * A 40 × 20 × 10 mm plate at `at`, with a round hole of `holeR` at `hole`
 * (relative to the plate's corner): the faces, edges and vertices Onshape's
 * bodydetails would list (simplified, the same for every call).
 */
function plate(at: P, hole: { x: number; y: number }, holeR = 0.004) {
  const o = (x: number, y: number, z: number) => p(at.x + x, at.y + y, at.z + z);
  const box = (a: P, b: P) => ({ minCorner: a, maxCorner: b });
  const hc = o(hole.x, hole.y, 0);
  return {
    bodies: [
      {
        faces: [
          { area: 0.04 * 0.02 - Math.PI * holeR ** 2, box: box(o(0, 0, 0), o(0.04, 0.02, 0)), surface: { type: "PLANE" } },
          { area: 0.04 * 0.02 - Math.PI * holeR ** 2, box: box(o(0, 0, 0.01), o(0.04, 0.02, 0.01)), surface: { type: "PLANE" } },
          { area: 0.04 * 0.01, box: box(o(0, 0, 0), o(0.04, 0, 0.01)), surface: { type: "PLANE" } },
          { area: 0.02 * 0.01, box: box(o(0, 0, 0), o(0, 0.02, 0.01)), surface: { type: "PLANE" } },
          {
            area: 2 * Math.PI * holeR * 0.01,
            box: box(o(hole.x - holeR, hole.y - holeR, 0), o(hole.x + holeR, hole.y + holeR, 0.01)),
            surface: { type: "CYLINDER", radius: holeR },
          },
        ],
        edges: [
          { length: 0.04, curve: { type: "LINE" } },
          { length: 0.02, curve: { type: "LINE" } },
          { length: 2 * Math.PI * holeR, curve: { type: "CIRCLE", radius: holeR, origin: hc } },
          { length: 2 * Math.PI * holeR, curve: { type: "CIRCLE", radius: holeR, origin: o(hole.x, hole.y, 0.01) } },
        ],
        vertices: [{ point: o(0, 0, 0) }, { point: o(0.04, 0, 0) }, { point: o(0.04, 0.02, 0.01) }],
      },
    ],
  };
}

const centre = { x: 0.02, y: 0.01 };

describe("geometryHash", () => {
  it("is 32 hex characters, and the same for the same shape", async () => {
    const a = await geometryHashOf(plate(p(0, 0, 0), centre));
    expect(a).toMatch(/^[0-9a-f]{32}$/);
    expect(await geometryHashOf(plate(p(0, 0, 0), centre))).toBe(a);
  });

  it("ignores where the part sits in its Part Studio", async () => {
    const a = await geometryHashOf(plate(p(0, 0, 0), centre));
    expect(await geometryHashOf(plate(p(0.005, -0.2, 1.5), centre))).toBe(a);
  });

  it("changes when a hole moves or its diameter changes, and comes back when undone", async () => {
    const a = await geometryHashOf(plate(p(0, 0, 0), centre));
    const moved = await geometryHashOf(plate(p(0, 0, 0), { x: 0.012, y: 0.01 }));
    const wider = await geometryHashOf(plate(p(0, 0, 0), centre, 0.005));
    expect(moved).not.toBe(a);
    expect(wider).not.toBe(a);
    expect(await geometryHashOf(plate(p(0, 0, 0), centre))).toBe(a);
  });

  it("changes when an oval cut is turned in place (same size and centre)", async () => {
    // The plate with an elliptical cut 12 × 6 mm at its centre, along x, or turned 90° (along y).
    const withOval = (alongX: boolean) => {
      const body = plate(p(0, 0, 0), centre);
      const [hx, hy] = alongX ? [0.006, 0.003] : [0.003, 0.006];
      body.bodies[0].faces[4] = {
        area: Math.PI * (0.006 + 0.003) * 0.01, // the same wall area either way
        box: { minCorner: p(0.02 - hx, 0.01 - hy, 0), maxCorner: p(0.02 + hx, 0.01 + hy, 0.01) },
        surface: { type: "OTHER" } as { type: string; radius: number },
      };
      return body;
    };
    const along = await geometryHashOf(withOval(true));
    expect(await geometryHashOf(withOval(false))).not.toBe(along);
    expect(await geometryHashOf(withOval(true))).toBe(along);
  });

  it("notices a change of a few micrometres, not float noise", () => {
    const a = geometryFingerprint(plate(p(0, 0, 0), centre));
    expect(geometryFingerprint(plate(p(0, 0, 0), { x: 0.02 + 1e-11, y: 0.01 }))).toBe(a);
    expect(geometryFingerprint(plate(p(0, 0, 0), { x: 0.02 + 1e-5, y: 0.01 }))).not.toBe(a);
  });

  it("is empty when Onshape gives no body", async () => {
    expect(await geometryHashOf({ bodies: [] })).toBe("");
    expect(await geometryHashOf(null)).toBe("");
  });

  it("reads bodydetails at the document's microversion (not the live workspace), in the part's configuration", async () => {
    onshapeJson.mockResolvedValue(plate(p(0, 0, 0), centre));
    getCurrentMicroversion.mockResolvedValue("mv1");
    const at = documentMicroversionReader();
    const row = testRow({ entityID: "JHD", configuration: "Size=Big", documentID: "d1", wvmType: "w", wvmID: "w1", elementID: "e1" });
    expect(await readGeometryHash(row, at)).toMatch(/^[0-9a-f]{32}$/);
    expect(onshapeJson).toHaveBeenCalledWith("/v9/parts/d/d1/m/mv1/e/e1/partid/JHD/bodydetails?configuration=Size%3DBig");
    // One microversion per workspace for the whole publish.
    await readGeometryHash(testRow({ entityID: "K", documentID: "d1", wvmType: "w", wvmID: "w1", elementID: "e2" }), at);
    expect(getCurrentMicroversion).toHaveBeenCalledTimes(1);
    expect(onshapeJson).toHaveBeenLastCalledWith("/v9/parts/d/d1/m/mv1/e/e2/partid/K/bodydetails");
    // A version is already fixed: read there, no microversion asked.
    await readGeometryHash(testRow({ entityID: "V", documentID: "d2", wvmType: "v", wvmID: "v1", elementID: "e3" }), at);
    expect(onshapeJson).toHaveBeenLastCalledWith("/v9/parts/d/d2/v/v1/e/e3/partid/V/bodydetails");
    expect(getCurrentMicroversion).toHaveBeenCalledTimes(1);
  });

  it("doesn't read the live workspace when its microversion can't be read (the hash is left out)", async () => {
    onshapeJson.mockReset();
    getCurrentMicroversion.mockReset();
    getCurrentMicroversion.mockRejectedValue({ message: "Onshape request failed (500)" });
    const row = testRow({ entityID: "JHD", documentID: "d1", wvmType: "w", wvmID: "w1", elementID: "e1" });
    await expect(readGeometryHash(row, documentMicroversionReader())).rejects.toBeTruthy();
    expect(onshapeJson).not.toHaveBeenCalled();
  });
});
