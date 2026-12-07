/**
 * Security review H2b: refused unsigned writes (EXTENSION_SIGNIN=required)
 * are counted by day and source only, under a fixed route and no name, so a
 * caller's own X-Updated-By or path can't make new rows; and a flush adds at
 * most MAX_ROWS_PER_FLUSH rows.
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { serverMongoose } from "../helpers/testApp";

type Rec = Record<string, any>;
let writes: Rec[][] = [];
let mod: typeof import("../../../server/services/auth/unsignedWrites");

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    const mongoose = await serverMongoose();
    Object.defineProperty(mongoose.connection, "readyState", { get: () => 1, configurable: true });
    ((await import("../../../server/models/UnsignedWrite")).default as any).bulkWrite = async (ops: Rec[]) => { writes.push(ops); return {}; };
    mod = await import("../../../server/services/auth/unsignedWrites");
});
beforeEach(async () => {
    await mod.flushUnsignedWrites();
    writes = [];
});

/** A request as the counter reads it. */
const request = (method: string, path: string, headers: Record<string, string>): any => ({ method, path, get: (name: string) => headers[name] });

describe("refused unsigned writes", () => {
    it("are one row per day, source and method, whatever name or path they send", async () => {
        for (let i = 0; i < 50; i++) {
            mod.countUnsignedWrite(request("POST", `/drive/staging/anything-${"x".repeat(i)}`, { "X-Updated-By": `Name ${i}`, Origin: "moz-extension://abc" }), "refused");
            mod.countUnsignedWrite(request("DELETE", `/db/part/id/p${i}`, { "X-Updated-By": `Other ${i}` }), "refused");
        }
        await mod.flushUnsignedWrites();
        const filters = writes.flat().map((op) => op.updateOne.filter);
        expect(filters).toHaveLength(2);
        expect(filters).toEqual(expect.arrayContaining([
            expect.objectContaining({ source: "Firefox extension", route: "POST an extension route", who: "", outcome: "refused" }),
            expect.objectContaining({ source: "no Origin (other browser)", route: "DELETE an extension route", who: "", outcome: "refused" }),
        ]));
        expect(writes.flat().reduce((sum, op) => sum + op.updateOne.update.$inc.count, 0)).toBe(100);
    });
});

describe("a flush", () => {
    it(`adds at most ${200} rows; more new kinds are only counted as dropped`, async () => {
        for (let i = 0; i < 300; i++) mod.countUnsignedWrite(request("POST", "/db/part/id/x", { "X-Updated-By": `Name ${i}` }), "allowed");
        // A kind already kept still counts.
        mod.countUnsignedWrite(request("POST", "/db/part/id/x", { "X-Updated-By": "Name 0" }), "allowed");
        await mod.flushUnsignedWrites();
        const ops = writes.flat();
        expect(ops).toHaveLength(mod.MAX_ROWS_PER_FLUSH);
        expect(ops.find((op) => op.updateOne.filter.who === "Name 0")?.updateOne.update.$inc.count).toBe(2);
        // The next 30 s start empty again.
        writes = [];
        mod.countUnsignedWrite(request("POST", "/db/part/id/x", { "X-Updated-By": "Name 250" }), "allowed");
        await mod.flushUnsignedWrites();
        expect(writes.flat()).toHaveLength(1);
    });
});
