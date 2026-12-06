import { describe, expect, it } from "vitest";

// Telemetry (reached through the imports) listens for the page closing: give it a stand-in.
(globalThis as { addEventListener?: unknown }).addEventListener ??= () => {};
const { recordLookup } = await import("../../../../../extension/panel/bom/load/requestPool");

describe("recordLookup (one item's saved record while loading the tree)", () => {
  it("returns the record, or null when it isn't saved", async () => {
    expect(await recordLookup(Promise.resolve({ id: "x" }))).toEqual({ record: { id: "x" } });
    expect(await recordLookup(Promise.reject({ statusCode: 404, message: "Not found" }))).toEqual({ record: null });
  });

  it("keeps loading when the server refuses one item's lookup (400), in plain words with a technical line (6.1.5)", async () => {
    const refused = { statusCode: 400, message: "Not an Onshape key (24-character hex IDs, wvmType w, v or m)" };
    const { record, problem } = await recordLookup(Promise.reject(refused));
    expect(record).toBeNull();
    expect(problem).toMatch(/^Something went wrong\. Take a screenshot/);
    expect(problem).toMatch(/Looking up a saved record/);
    expect(problem).not.toMatch(/hex IDs/);
  });

  it("still fails the load when the server is down or broken", async () => {
    await expect(recordLookup(Promise.reject({ statusCode: 500, message: "boom" }))).rejects.toMatchObject({ statusCode: 500 });
    await expect(recordLookup(Promise.reject({ message: "Failed to fetch" }))).rejects.toMatchObject({ message: "Failed to fetch" });
  });
});
