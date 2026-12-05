/**
 * Onshape ID checks (security review H1, hotfix 6.2.1): part and BOM table IDs
 * may contain "/" and "+" (e.g. "J/D"), and must still refuse anything that
 * could act as an operator or break out of a plain string.
 */
import { describe, expect, it } from "vitest";
import { ENTITY_ID, RECORD_ID, validBodyOnshapeID } from "../../../../server/lib/onshapeIds";

const D = "0123456789abcdef01234567", W = "89abcdef0123456789abcdef", E = "fedcba9876543210fedcba98";
const record = (entity: string) => `${D}_w_${W}_${E}_${entity}`;
const key = (partID: string) => ({ documentID: D, wvmType: "w", wvmID: W, elementID: E, partID });

const ONSHAPE_IDS = ["JHD", "J/D", "R/HD", "JF+/D=", "JFD/", "J:1.2_x-y", "a".repeat(100)];
const REFUSED = ["", "J D", "$gt", "J\u0000D", "J\nD", "a".repeat(101), "J\\D", "J*D", "J{D}", "Jé"];

describe("ENTITY_ID", () => {
    it.each(ONSHAPE_IDS)("accepts Onshape-style ID %j", (id) => expect(ENTITY_ID.test(id)).toBe(true));
    it.each(REFUSED)("refuses %j", (id) => expect(ENTITY_ID.test(id)).toBe(false));
});

describe("RECORD_ID", () => {
    it.each(ONSHAPE_IDS)("accepts a record ID ending in %j", (id) => expect(RECORD_ID.test(record(id))).toBe(true));
    it.each(REFUSED)("refuses a record ID ending in %j", (id) => expect(RECORD_ID.test(record(id))).toBe(false));
    it("still needs the 24-hex Onshape IDs and wvmType", () => {
        expect(RECORD_ID.test(`${D}_x_${W}_${E}_J/D`)).toBe(false);
        expect(RECORD_ID.test(`${D.slice(1)}_w_${W}_${E}_J/D`)).toBe(false);
    });
});

describe("validBodyOnshapeID", () => {
    it("accepts a part ID with a slash", () => expect(validBodyOnshapeID(key("J/D"), "partID")).toBe(true));
    it("refuses an operator object as the part ID", () => expect(validBodyOnshapeID({ ...key("x"), partID: { $gt: "" } }, "partID")).toBe(false));
    it("refuses a part ID with a space", () => expect(validBodyOnshapeID(key("J D"), "partID")).toBe(false));
});
