import { describe, expect, it, vi } from "vitest";
import { createPartResolver, RESOLVE_BATCH, type ResolveItem } from "../../../../../extension/panel/bom/load/partResolver";
import type { PartModel } from "../../../../../shared/util/misc/models";

const rec = (id: string) => ({ id }) as PartModel;
const echo = (items: ResolveItem[]) => Promise.resolve({ results: items.map((i) => ({ record: rec(i.key), matchedBy: "id" })) });

describe("createPartResolver (POST /db/part/resolve, 2026-12-05)", () => {
  it("sends the lookups of one tick together, answering each in order", async () => {
    const post = vi.fn(echo);
    const resolve = createPartResolver(post, async () => null);
    const found = await Promise.all(["a", "b", "c"].map((key) => resolve({ key, catalogNumber: key === "b" ? "2714-0001" : undefined })));
    expect(found.map((r) => r?.id)).toEqual(["a", "b", "c"]);
    expect(post).toHaveBeenCalledTimes(1);
    expect(post.mock.calls[0][0]).toEqual([{ key: "a" }, { key: "b", catalogNumber: "2714-0001" }, { key: "c" }]);
  });

  it(`splits more than ${RESOLVE_BATCH} lookups into requests of at most ${RESOLVE_BATCH}`, async () => {
    const post = vi.fn(echo);
    const resolve = createPartResolver(post, async () => null);
    const keys = Array.from({ length: RESOLVE_BATCH + 3 }, (_, i) => `k${i}`);
    const found = await Promise.all(keys.map((key) => resolve({ key })));
    expect(found.map((r) => r?.id)).toEqual(keys);
    expect(post.mock.calls.map((c) => c[0].length)).toEqual([RESOLVE_BATCH, 3]);
  });

  it("no record → null", async () => {
    const resolve = createPartResolver(async () => ({ results: [{ record: null, matchedBy: null }] }), async () => rec("x"));
    expect(await resolve({ key: "a" })).toBeNull();
  });

  it("an older server without the route (404): looks each part up by key, from then on too", async () => {
    const post = vi.fn(() => Promise.reject({ statusCode: 404 }));
    const byKey = vi.fn(async (i: ResolveItem) => (i.key === "gone" ? null : rec(i.key)));
    const resolve = createPartResolver(post, byKey);
    expect(await Promise.all([resolve({ key: "a" }), resolve({ key: "gone" })])).toEqual([rec("a"), null]);
    expect(await resolve({ key: "b" })).toEqual(rec("b"));
    expect(post).toHaveBeenCalledTimes(1);
    expect(byKey).toHaveBeenCalledTimes(3);
  });

  it("a refused batch (400, e.g. one bad key): each part by key, so only that part fails; the next batch is sent again", async () => {
    const post = vi.fn((items: ResolveItem[]) => (items.some((i) => i.key === "bad") ? Promise.reject({ statusCode: 400 }) : echo(items)));
    const byKey = vi.fn(async (i: ResolveItem) => (i.key === "bad" ? Promise.reject({ statusCode: 400, message: "Not an Onshape key" }) : rec(i.key)));
    const resolve = createPartResolver(post, byKey);
    const [good, bad] = [resolve({ key: "a" }), resolve({ key: "bad" })];
    expect(await good).toEqual(rec("a"));
    await expect(bad).rejects.toMatchObject({ statusCode: 400 });
    expect(await resolve({ key: "b" })).toEqual(rec("b"));
    expect(post).toHaveBeenCalledTimes(2);
    expect(byKey).toHaveBeenCalledTimes(2);
  });

  it("other failures fail every lookup of the batch", async () => {
    const resolve = createPartResolver(() => Promise.reject({ statusCode: 500, message: "boom" }), async () => null);
    const both = [resolve({ key: "a" }), resolve({ key: "b" })];
    for (const p of both) await expect(p).rejects.toMatchObject({ statusCode: 500 });
  });
});
