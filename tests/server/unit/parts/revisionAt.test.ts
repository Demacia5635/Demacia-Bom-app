/**
 * Part.revisionAt: when the revision was last set or raised (the work order's
 * "Last updated"). Set by revisionUpdate with every set or bump, cleared with
 * the revision when a part becomes standard, and server-only.
 */
import { describe, expect, it, vi } from "vitest";

vi.hoisted(() => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
});
import { revisionUpdate } from "../../../../server/controllers/parts/partRevision";
import { cleanUpdateBody } from "../../../../server/controllers/shared/upsert";

const NOW = new Date("2026-12-24T12:00:00Z");
const made = { id: "p", name: "Plate", catalogNumber: "2714-1102", partType: "regular" };

describe("revisionUpdate sets revisionAt", () => {
    it("a new made part: revision 1, dated now", () => {
        expect(revisionUpdate(null, made, NOW)).toEqual({ $set: { revision: 1, revisionAt: NOW } });
    });
    it("coming back from standard: 1 again, dated now", () => {
        expect(revisionUpdate({ ...made, partType: "standard" }, { partType: "regular" }, NOW)).toEqual({ $set: { revision: 1, revisionAt: NOW } });
    });
    it("an older record without a whole-number revision: 1, or 2 on a shape change, dated now", () => {
        expect(revisionUpdate({ ...made, revision: "B" }, { comments: "x" }, NOW)).toEqual({ $set: { revision: 1, revisionAt: NOW } });
        expect(revisionUpdate({ ...made, geometryHash: "a" }, { geometryHash: "b" }, NOW)).toEqual({ $set: { revision: 2, revisionAt: NOW } });
    });
    it("every bump: $inc and a new date", () => {
        expect(revisionUpdate({ ...made, revision: 3, revisionAt: new Date("2026-01-01"), geometryHash: "a" }, { geometryHash: "b" }, NOW))
            .toEqual({ $inc: { revision: 1 }, $set: { revisionAt: NOW } });
    });
    it("a save that doesn't change the shape leaves both", () => {
        expect(revisionUpdate({ ...made, revision: 3, revisionAt: new Date("2026-01-01"), geometryHash: "a" }, { geometryHash: "a", comments: "x" }, NOW)).toEqual({});
    });
    it("becoming standard clears both; a standard part without them gets nothing", () => {
        expect(revisionUpdate({ ...made, revision: 3, revisionAt: new Date("2026-01-01") }, { partType: "standard" }, NOW))
            .toEqual({ $unset: { revision: "", revisionAt: "" } });
        expect(revisionUpdate({ ...made, partType: "standard" }, { comments: "x" }, NOW)).toEqual({});
    });
    it("a request body can't set it", () => {
        expect(cleanUpdateBody({ revisionAt: "2030-01-01", name: "x" })).toEqual({ name: "x" });
    });
});
