/**
 * cleanUpdateBody (security review L2 and H6): a request body becomes plain
 * field values for a $set, without operators, dotted keys, server-owned fields
 * or prototype keys, at the top level and (H6) at any depth.
 */
import { describe, expect, it } from "vitest";
import { cleanUpdateBody } from "../../../../../server/controllers/shared/upsert";

/** As express.json parses it: "__proto__" becomes an own key. */
const parsed = (json: string) => JSON.parse(json);

describe("cleanUpdateBody", () => {
    it("keeps plain fields, nested objects and arrays", () => {
        expect(cleanUpdateBody({ name: "Plate", onshapeID: { documentID: "d", partID: "J/D" }, parts: [{ partID: "p", quantity: 2 }] }))
            .toEqual({ name: "Plate", onshapeID: { documentID: "d", partID: "J/D" }, parts: [{ partID: "p", quantity: 2 }] });
    });
    it("drops top-level operators, dotted keys, server-owned and prototype keys", () => {
        const body = parsed('{"$unset":{"name":1},"parts.0.partID":"x","id":"other","revision":9,"updatedBy":"me","__proto__":{"admin":true},"name":"ok"}');
        expect(cleanUpdateBody(body)).toEqual({ name: "ok" });
    });
    it("drops nested prototype keys (H6)", () => {
        const body = parsed('{"onshapeID":{"documentID":"d","__proto__":{"polluted":true},"constructor":{"prototype":{"x":1}}},"parts":[{"partID":"p","__proto__":{"polluted":true}}]}');
        const clean = cleanUpdateBody(body) as any;
        expect(Object.keys(clean.onshapeID)).toEqual(["documentID"]);
        expect(Object.keys(clean.parts[0])).toEqual(["partID"]);
        expect(({} as any).polluted).toBeUndefined();
    });
    it("drops nested $ keys", () => {
        expect(cleanUpdateBody({ parts: [{ partID: "p", $where: "1" }] })).toEqual({ parts: [{ partID: "p" }] });
    });
    it("cuts nesting deeper than 20 levels", () => {
        let deep: any = { leaf: true };
        for (let i = 0; i < 30; i++) deep = { child: deep };
        const clean = cleanUpdateBody({ deep }) as any;
        let level = clean.deep;
        let depth = 0;
        while (level && typeof level === "object") { level = level.child; depth++; }
        expect(depth).toBeLessThanOrEqual(21);
    });
    it("returns {} for anything but an object", () => {
        expect(cleanUpdateBody(null)).toEqual({});
        expect(cleanUpdateBody([1, 2])).toEqual({});
        expect(cleanUpdateBody("x")).toEqual({});
    });
});
