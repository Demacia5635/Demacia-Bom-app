/**
 * POST /db/part/resolve: which saved part each Onshape part is. By catalog
 * number (made parts), then by record id, then by the Onshape part a record is
 * linked to now. Read-only and open.
 */
import type { Server } from "node:http";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { serverMongoose } from "../../helpers/testApp";

vi.setConfig({ hookTimeout: 120_000, testTimeout: 60_000 });

const D = "0123456789abcdef01234567", W = "89abcdef0123456789abcdef", E = "fedcba9876543210fedcba98";
const V = "aaaaaaaaaaaaaaaaaaaaaaaa";
const keyID = (partID: string, wvm = `w_${W}`) => `${D}_${wvm}_${E}_${partID}`;
const onshapeID = (partID: string) => ({ documentID: D, wvmType: "w", wvmID: W, elementID: E, partID });

type Rec = Record<string, any>;
const store: Rec[] = [
    // Re-keyed by Onshape RcID -> RbID, already re-linked, number cleared since.
    { id: keyID("RcID"), name: "Plate", onshapeID: onshapeID("RbID"), updatedAt: "2026-12-04" },
    { id: keyID("RQGD"), name: "Pulley", catalogNumber: "2714-2007", catalogKey: "2714-2007", onshapeID: onshapeID("RQGD"), updatedAt: "2026-12-01" },
    // Two records with one key (only possible without the unique index): the newer one wins.
    { id: keyID("RyCD"), name: "Part 13", catalogNumber: "2710-3004", catalogKey: "2710-3004", onshapeID: onshapeID("RyCD"), updatedAt: "2026-12-02" },
    { id: keyID("R0CD"), name: "Part 13", catalogNumber: " 2710-3004", catalogKey: "2710-3004", onshapeID: onshapeID("R0CD"), updatedAt: "2026-12-03" },
    // Saved before catalogKey existed and never merged: not found by its number (no text matching).
    { id: keyID("ROLD"), name: "Old", catalogNumber: "2710-3999", updatedAt: "2026-11-01" },
    // Bought: its number doesn't identify it.
    { id: keyID("RWCH"), name: "Kraken", catalogNumber: "WCP-0941", isStandardContent: true, updatedAt: "2026-11-15" },
    // A Standard Content nut saved before configurations were stored: one record for every size.
    { id: keyID("RNUT"), name: "Hex nut M10", isStandardContent: true, onshapeID: onshapeID("RNUT"), updatedAt: "2026-12-07" },
    // A configured screw saved per size.
    { id: keyID("RSCR_c11111111"), name: "Screw M5", isStandardContent: true, onshapeID: { ...onshapeID("RSCR"), configuration: "Size=M5" }, updatedAt: "2026-12-24" },
    { id: keyID("RSCR_c22222222"), name: "Screw M10", isStandardContent: true, onshapeID: { ...onshapeID("RSCR"), configuration: "Size=M10" }, updatedAt: "2026-12-23" },
];
let server: Server;
let api = "";

function matches(doc: Rec, query: Rec): boolean {
    return Object.entries(query).every(([field, cond]) => {
        if (field === "$or") return (cond as Rec[]).some((q) => matches(doc, q));
        const value = field.split(".").reduce((v: any, k) => v?.[k], doc);
        if (cond && typeof cond === "object" && "$in" in cond) {
            return cond.$in.some((c: unknown) => (c instanceof RegExp ? typeof value === "string" && c.test(value) : c === value));
        }
        return value === cond;
    });
}

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    const Part = (await import("../../../../server/models/Part")).default as any;
    Part.find = (q: Rec) => ({ lean: async () => structuredClone(store.filter((d) => matches(d, q))) });
    const mongoose = await serverMongoose();
    const app = (await import("../../../../server/app")).default;
    Object.defineProperty(mongoose.connection, "readyState", { get: () => 1, configurable: true });
    server = app.listen(0);
    await new Promise((resolve) => server.once("listening", resolve));
    api = `http://127.0.0.1:${(server.address() as any).port}/api/db/part/resolve`;
});
afterAll(() => server?.close());

/** No session, no Origin: the route is open. */
const resolve = (body: unknown) => fetch(api, {
    method: "POST",
    headers: { "x-client-secret": "test-client-secret", "Content-Type": "application/json" },
    body: JSON.stringify(body),
});
const results = async (items: Rec[]) => {
    const r = await resolve({ items });
    expect(r.status).toBe(200);
    return (await r.json()).results as { record: Rec | null; matchedBy: string | null }[];
};

describe("POST /db/part/resolve", () => {
    it("finds a re-keyed part by its catalog number, whatever its new key", async () => {
        const [hit] = await results([{ key: keyID("RNEW"), catalogNumber: "2714-2007 " }]);
        expect(hit).toMatchObject({ matchedBy: "catalogNumber", record: { id: keyID("RQGD") } });
    });
    it("prefers the number over the key", async () => {
        const [hit] = await results([{ key: keyID("RcID"), catalogNumber: "2714-2007" }]);
        expect(hit.record?.id).toBe(keyID("RQGD"));
    });
    it("finds by catalogKey only, never by matching the raw text", async () => {
        const [hit] = await results([{ key: keyID("RNEW"), catalogNumber: "2710-3999" }]);
        expect(hit).toEqual({ record: null, matchedBy: null });
    });
    it("returns the newest of two records with one key", async () => {
        const [hit] = await results([{ key: keyID("RNEW"), catalogNumber: "2710-3004" }]);
        expect(hit.record?.id).toBe(keyID("R0CD"));
    });
    it("doesn't identify bought parts by their number", async () => {
        const [byNumber, byKey] = await results([
            { key: keyID("RNEW"), catalogNumber: "WCP-0941" },
            { key: keyID("RWCH"), catalogNumber: "WCP-0941" },
        ]);
        expect(byNumber).toEqual({ record: null, matchedBy: null });
        expect(byKey).toMatchObject({ matchedBy: "id", record: { id: keyID("RWCH") } });
    });
    it("falls back to the id, and a placeholder number counts as none", async () => {
        const [hit] = await results([{ key: keyID("RQGD"), catalogNumber: "N/A" }]);
        expect(hit).toMatchObject({ matchedBy: "id", record: { id: keyID("RQGD") } });
    });
    it("then to the Onshape part a record is linked to now (any workspace or version)", async () => {
        const [hit] = await results([{ key: keyID("RbID", `v_${V}`) }]);
        expect(hit).toMatchObject({ matchedBy: "onshapeID", record: { id: keyID("RcID") } });
    });
    it("answers null for a part never saved, keeping the order", async () => {
        const list = await results([{ key: keyID("RZZZ") }, { key: keyID("RQGD") }, { key: keyID("RYYY"), catalogNumber: "9999-0001" }]);
        expect(list.map((r) => r.record?.id ?? null)).toEqual([null, keyID("RQGD"), null]);
    });
    it("answers an empty list for no items", async () => {
        expect(await results([])).toEqual([]);
    });
    it.each([
        ["no items list", {}],
        ["a key that isn't an Onshape key", { items: [{ key: "x" }] }],
        ["an operator as key", { items: [{ key: { $gt: "" } }] }],
        ["a catalog number that isn't text", { items: [{ key: keyID("RQGD"), catalogNumber: { $ne: 1 } }] }],
        ["more than 500 items", { items: Array.from({ length: 501 }, () => ({ key: keyID("RQGD") })) }],
    ])("refuses %s (400)", async (_, body) => {
        expect((await resolve(body)).status).toBe(400);
    });
});

describe("POST /db/part/resolve: configured parts (one record per size)", () => {
    it("a configured item never matches a record without a configuration by onshapeID", async () => {
        const [hit] = await results([{ key: keyID("RNUT_cabcdef01"), configuration: "Size=M5" }]);
        expect(hit).toEqual({ record: null, matchedBy: null });
    });
    it("a configured item matches by onshapeID only the record of its own configuration", async () => {
        const [m10, m5, m8] = await results([
            { key: keyID("RSCR_c33333333", `v_${V}`), configuration: "Size=M10" },
            { key: keyID("RSCR_c44444444"), configuration: "Size=M5" },
            { key: keyID("RSCR_c55555555"), configuration: "Size=M8" },
        ]);
        expect(m10).toMatchObject({ matchedBy: "onshapeID", record: { id: keyID("RSCR_c22222222") } });
        expect(m5).toMatchObject({ matchedBy: "onshapeID", record: { id: keyID("RSCR_c11111111") } });
        expect(m8).toEqual({ record: null, matchedBy: null });
    });
    it("its own record id still matches first", async () => {
        const [hit] = await results([{ key: keyID("RSCR_c22222222"), configuration: "Size=M10" }]);
        expect(hit).toMatchObject({ matchedBy: "id", record: { id: keyID("RSCR_c22222222") } });
    });
    it("without a configuration (absent, null or \"\") it matches records without one, as before", async () => {
        const [absent, empty, legacy] = await results([
            { key: keyID("RNUT", `v_${V}`) },
            { key: keyID("RNUT", `v_${V}`), configuration: "" },
            { key: keyID("RNUT", `v_${V}`), configuration: null },
        ]);
        for (const hit of [absent, empty, legacy]) expect(hit).toMatchObject({ matchedBy: "onshapeID", record: { id: keyID("RNUT") } });
    });
    it("without a configuration it never lands on a size's record", async () => {
        const [absent, empty, legacy] = await results([
            { key: keyID("RSCR", `v_${V}`) },
            { key: keyID("RSCR", `v_${V}`), configuration: "" },
            { key: keyID("RSCR", `v_${V}`), configuration: null },
        ]);
        for (const hit of [absent, empty, legacy]) expect(hit).toEqual({ record: null, matchedBy: null });
    });
    it.each([
        ["a number", 5],
        ["an object", { $ne: "" }],
        ["over 500 characters", "a".repeat(501)],
        ["a control character", "Size=M5\nx"],
    ])("refuses a configuration that is %s (400)", async (_, configuration) => {
        expect((await resolve({ items: [{ key: keyID("RSCR_c11111111"), configuration }] })).status).toBe(400);
    });
});
