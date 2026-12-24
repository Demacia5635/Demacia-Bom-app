import { describe, expect, it, vi } from "vitest";

// Telemetry (reached through the imports) listens for the page closing: give it a stand-in.
(globalThis as { addEventListener?: unknown }).addEventListener ??= () => {};
vi.mock("../../../../../shared/util/api/ApiService", () => ({ fetchFromApi: vi.fn(), authHeader: () => ({}), setAuthHooks: () => {}, ApiRequestError: class extends Error {} }));
const { assemblyPictureVersion, subtreeVersions } = await import("../../../../../extension/panel/bom/load/modelVersions");
const { testRow } = await import("../rows/testRows");

// A robot with two sub-assemblies: a change in one doesn't remake the other's picture.
const rows = [
  testRow({ id: "top", isAssembly: true }),
  testRow({ id: "arm", parentId: "top", isAssembly: true }),
  testRow({ id: "claw", parentId: "arm", isAssembly: true }),
  testRow({ id: "finger", parentId: "claw" }),
  testRow({ id: "base", parentId: "top", isAssembly: true }),
  testRow({ id: "plate", parentId: "base" }),
];
const markers = (changes: Record<string, string | null> = {}) =>
  new Map<string, string | null>(rows.map((r) => [r.id, r.id in changes ? changes[r.id] : `m-${r.id}`]));

describe("each sub-assembly's picture version", () => {
  it("changes only with something in its own subtree", () => {
    const before = subtreeVersions(rows, markers());
    const after = subtreeVersions(rows, markers({ finger: "m-finger-2" }));
    expect(after.get("claw")).not.toBe(before.get("claw"));
    expect(after.get("arm")).not.toBe(before.get("arm"));
    expect(after.get("top")).not.toBe(before.get("top"));
    expect(after.get("base")).toBe(before.get("base"));
  });
  it("is unknown only for the subtrees holding an unknown marker", () => {
    const v = subtreeVersions(rows, markers({ plate: null }));
    expect(v.get("base")).toBeNull();
    expect(v.get("top")).toBeNull();
    expect(v.get("arm")).not.toBeNull();
  });
  it("falls back to the whole tree's when a row has none", () => {
    expect(assemblyPictureVersion({ id: "x" }, { byRow: new Map(), tree: "tree:1", bySubtree: new Map() })).toBe("tree:1");
    expect(assemblyPictureVersion({ id: "x" }, { byRow: new Map(), tree: "tree:1" })).toBe("tree:1");
  });
});
