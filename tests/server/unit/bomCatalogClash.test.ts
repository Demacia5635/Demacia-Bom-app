/**
 * Saving a BOM whose catalog number another assembly has: the 409 reply names
 * the other assembly and its catalog number (conflictsWith.catalogNumber), as
 * the part route's reply does, so the website can say it in its own words.
 */
import { beforeAll, describe, expect, it } from "vitest";

type Rec = Record<string, any>;
let store: Rec[] = [];
let mod: typeof import("../../../server/controllers/boms/bomNameClash");

const D = "0123456789abcdef01234567", W = "89abcdef0123456789abcdef";
const id = (n: number) => `${D}_w_${W}_${String(n).padStart(24, "a")}_${String(n + 50).padStart(24, "a")}`;

/** A query whose lean() gives these rows. */
const query = (rows: unknown): any => ({ lean: async () => rows, sort: () => query(rows) });

beforeAll(async () => {
    const Bom = (await import("../../../server/models/Bom")).default as any;
    Bom.findOne = (filter: Rec) => query(store.find((bom) => bom.id === filter.id) ?? null);
    Bom.find = (filter: Rec) => query(store.filter((bom) =>
        (filter.catalogNumber === undefined || bom.catalogNumber === filter.catalogNumber)
        && (filter.id?.$ne === undefined || bom.id !== filter.id.$ne)
        && (filter.id?.$in === undefined || filter.id.$in.includes(bom.id))));
    mod = await import("../../../server/controllers/boms/bomNameClash");
});

describe("CATALOG_NUMBER_TAKEN for an assembly", () => {
    it("names the other assembly and its catalog number", async () => {
        store = [{ id: id(1), name: "Arm", catalogNumber: "9901-1000" }];
        const clash = await mod.bomSaveClash(id(2), { name: "Wrist", catalogNumber: " 9901-1000 " });
        expect(clash).toMatchObject({
            code: "CATALOG_NUMBER_TAKEN",
            fields: ["catalogNumber"],
            conflictsWith: { id: id(1), name: "Arm", catalogNumber: "9901-1000" },
        });
    });
    it("saving the record that has it is fine", async () => {
        store = [{ id: id(1), name: "Arm", catalogNumber: "9901-1000" }];
        expect(await mod.bomSaveClash(id(1), { name: "Arm", catalogNumber: "9901-1000" })).toBeNull();
    });
});
