/**
 * Work-order files' two Drive roots (#40): CNC files (G-code, pictures) and
 * Drawings. The config reads the env once at start; each case sets its roots.
 */
import { beforeAll, describe, expect, it } from "vitest";

type Loaded = typeof import("../../../../server/services/productionFiles/productionFiles")
    & { needsProductionFolder: typeof import("../../../../server/controllers/workOrders/workOrderFiles").needsProductionFolder };
let m: Loaded;
let google: Record<string, unknown>;

beforeAll(async () => {
    process.env.CLIENT_SECRET = "test-client-secret";
    process.env.SESSION_SECRET = "s".repeat(40);
    google = (await import("../../../../server/config")).google as Record<string, unknown>;
    const files = await import("../../../../server/services/productionFiles/productionFiles");
    const routes = await import("../../../../server/controllers/workOrders/workOrderFiles");
    m = { ...files, needsProductionFolder: routes.needsProductionFolder };
});

/** The roots as the server would have read them from the env at start. */
function load(env: { cnc?: string; drawings?: string }): Loaded {
    google.cncFolderId = env.cnc;
    google.drawingsFolderId = env.drawings;
    return m;
}

/** A response that records the status and body it was given. */
function fakeRes() {
    const res: any = { statusCode: 200, body: undefined };
    res.status = (code: number) => { res.statusCode = code; return res; };
    res.json = (body: unknown) => { res.body = body; return res; };
    res.setHeader = () => res;
    return res;
}

describe("production file roots", () => {
    it("only the CNC root set: G-code and pictures upload, drawings answer 503", async () => {
        const m = load({ cnc: "cncRoot" });
        expect(m.productionConfigured("gcode")).toBe(true);
        expect(m.productionConfigured("picture")).toBe(true);
        expect(m.productionConfigured("drawing")).toBe(false);
        expect(m.productionConfigured()).toBe(true);
        expect(m.needsProductionFolder(fakeRes(), "gcode")).toBe(false);
        const res = fakeRes();
        expect(m.needsProductionFolder(res, "drawing")).toBe(true);
        expect(res.statusCode).toBe(503);
        expect(JSON.stringify(res.body)).toContain("FILES_NOT_CONFIGURED");
        await expect(m.partFolder("p1", "drawing")).rejects.toThrow(/drawing/);
    });

    it("only the Drawings root set: drawings upload, G-code and pictures answer 503", async () => {
        const m = load({ drawings: "drawRoot" });
        expect(m.productionConfigured("drawing")).toBe(true);
        expect(m.productionConfigured("gcode")).toBe(false);
        expect(m.productionConfigured("picture")).toBe(false);
        const res = fakeRes();
        expect(m.needsProductionFolder(res, "picture")).toBe(true);
        expect(res.statusCode).toBe(503);
    });

    it("neither set: nothing is configured", async () => {
        const m = load({});
        expect(m.productionConfigured()).toBe(false);
        expect(m.productionConfigured("gcode")).toBe(false);
        expect(m.productionConfigured("drawing")).toBe(false);
    });

    it("names a part's files by Catalog No. and kind, so G-code and picture pair up", async () => {
        const m = load({ cnc: "cncRoot" });
        const base = { catalogNumber: "2714-1102", revision: 3 };
        expect(m.driveNameOf({ ...base, kind: "gcode", ext: "nc" }, "current")).toBe("2714-1102-gcode v3 Up to date.nc");
        expect(m.driveNameOf({ ...base, kind: "picture", ext: "png" }, "current")).toBe("2714-1102-picture v3 Up to date.png");
        expect(m.driveNameOf({ ...base, kind: "drawing", ext: "pdf", seq: 2 }, "old")).toBe("2714-1102-drawing v3 Old (2).pdf");
    });
});
