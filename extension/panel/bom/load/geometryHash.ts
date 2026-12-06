/**
 * A part's shape fingerprint (`geometryHash`, saved with the part on Publish
 * BOM): the server bumps the part's revision when it changes. Built from
 * Onshape's bodydetails, measured relative to the centre of the part's own
 * bounding box, so it changes when the shape does (size, holes and where they
 * are, their diameter, fillet radii, curves) and not when the part is renamed
 * or moved in its Part Studio. Changing a shape and changing it back gives the
 * same fingerprint. Tested in a real Part Studio by the coordinator (R4);
 * mass properties and microversion IDs were rejected (see the commit).
 */
import { configQuery } from "../../onshape/configQuery";
import { getCurrentMicroversion, onshapeJson } from "../../onshape/onshapeDirect";
import type AssemblyBomRow from "../models/assemblyBomRow";
import { keyOf } from "../models/onshapeKeys";

type Point = { x?: number; y?: number; z?: number } | undefined;
interface BodyDetails {
  bodies?: {
    faces?: { area?: number; box?: { minCorner?: Point; maxCorner?: Point }; surface?: { type?: string; radius?: number } }[];
    edges?: { length?: number; curve?: { type?: string; radius?: number; origin?: Point } }[];
    vertices?: { point?: Point }[];
  }[];
}

/** Metres to the nearest micrometre (float noise doesn't change the fingerprint). */
const round6 = (x: number) => Math.round(x * 1e6) / 1e6;
const xyz = (p: Point): [number, number, number] => [p?.x ?? 0, p?.y ?? 0, p?.z ?? 0];
const mid = (a: Point, b: Point): [number, number, number] => {
  const [ax, ay, az] = xyz(a);
  const [bx, by, bz] = xyz(b);
  return [(ax + bx) / 2, (ay + by) / 2, (az + bz) / 2];
};

/**
 * The text that's hashed: the body's faces, edges and vertices, each sorted,
 * as distances from its bounding box's centre. "" when there's no body.
 */
export function geometryFingerprint(details: BodyDetails | null | undefined): string {
  const body = details?.bodies?.[0];
  if (!body) return "";
  const faces = body.faces ?? [];
  const edges = body.edges ?? [];
  const vertices = body.vertices ?? [];

  // 1. The centre of the part's own bounding box (over all its faces).
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const f of faces) {
    for (const corner of [f.box?.minCorner, f.box?.maxCorner]) {
      if (!corner) continue;
      xyz(corner).forEach((v, i) => {
        min[i] = Math.min(min[i], v);
        max[i] = Math.max(max[i], v);
      });
    }
  }
  const c = min.every(Number.isFinite) ? min.map((v, i) => (v + max[i]) / 2) : [0, 0, 0];

  // 2. Distance from that centre, to 1 µm.
  const dist = ([x, y, z]: [number, number, number]) => round6(Math.hypot(x - c[0], y - c[1], z - c[2]));

  // A face's box size too: a cut rotated in place (same size, same centre) changes it.
  // (So rotating a whole part in its Part Studio counts as a change, once.)
  const size = (a: Point, b: Point) => {
    const [ax, ay, az] = xyz(a);
    const [bx, by, bz] = xyz(b);
    return [bx - ax, by - ay, bz - az].map(round6).join(",");
  };
  const faceKeys = faces
    .map((f) =>
      [
        f.surface?.type,
        round6((f.area ?? 0) * 1e6),
        dist(mid(f.box?.minCorner, f.box?.maxCorner)),
        size(f.box?.minCorner, f.box?.maxCorner),
        f.surface?.radius ?? "",
      ].join(":")
    )
    .sort();
  const edgeKeys = edges
    .map((e) =>
      [
        e.curve?.type,
        typeof e.curve?.radius === "number" ? round6(e.curve.radius) : "",
        e.curve?.origin ? dist(xyz(e.curve.origin)) : "-",
        typeof e.length === "number" ? round6(e.length) : "",
      ].join(":")
    )
    .sort();
  const vertexKeys = vertices.map((v) => dist(xyz(v.point))).sort((a, b) => a - b);
  return JSON.stringify([faceKeys, edgeKeys, vertexKeys]);
}

/** SHA-256 of the fingerprint, as hex, first 32 characters; "" when there's no body. */
export async function geometryHashOf(details: BodyDetails | null | undefined): Promise<string> {
  const text = geometryFingerprint(details);
  if (!text) return "";
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

/**
 * The document microversion to read a row's part at, one request per
 * workspace per Publish BOM (create one reader per publish). Reading a
 * workspace while Onshape is still regenerating (right after an edit) can give
 * an in-between shape, so an untouched part would look changed; reading at a
 * fixed microversion gives the same answer every time. Versions and
 * microversions already are fixed: their own ID.
 */
export function documentMicroversionReader(): (row: AssemblyBomRow) => Promise<{ wvmType: string; wvmID: string }> {
  const workspaces = new Map<string, Promise<string>>();
  return async (row) => {
    if (row.wvmType !== "w") return { wvmType: row.wvmType, wvmID: row.wvmID };
    const key = `${row.documentID}/${row.wvmID}`;
    let request = workspaces.get(key);
    if (!request) {
      request = getCurrentMicroversion(row.documentID, row.wvmID);
      // A failed read is asked again by the next part (not remembered).
      request.catch(() => workspaces.delete(key));
      workspaces.set(key, request);
    }
    return { wvmType: "m", wvmID: await request };
  };
}

/**
 * A part's geometryHash from Onshape (one request, in the configuration used
 * in the assembly, at the document microversion `at` gives), waiting and
 * retrying when rate-limited. "" when Onshape gave no body; throws when it
 * can't be read, the microversion included (the caller leaves it out).
 */
export async function readGeometryHash(
  row: AssemblyBomRow,
  at: (row: AssemblyBomRow) => Promise<{ wvmType: string; wvmID: string }> = documentMicroversionReader()
): Promise<string> {
  const k = keyOf(row);
  const { wvmType, wvmID } = await at(row);
  // Encoded so the Chrome shell's allow-list takes it (configQuery).
  const config = configQuery(row.configuration, "?");
  const path =
    `/v9/parts/d/${k.documentID}/${wvmType}/${wvmID}/e/${k.elementID}` +
    `/partid/${encodeURIComponent(row.entityID)}/bodydetails${config}`;
  for (let attempt = 0; ; attempt++) {
    try {
      return await geometryHashOf(await onshapeJson<BodyDetails>(path));
    } catch (err) {
      if ((err as { onshapeStatus?: number })?.onshapeStatus === 429 && attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 2000 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
}
