import { describe, expect, it } from "vitest";
import { workOrderLabel } from "../../../../server/lib/workOrderLabel";

describe("workOrderLabel (#50: the serial number names a work order)", () => {
    it("the serial number first, then the name, then the id", () => {
        expect(workOrderLabel({ serialNumber: 1042, name: "Intake", id: "wo-1" })).toBe("1042");
        expect(workOrderLabel({ name: "Intake", id: "wo-1" })).toBe("Intake");
        expect(workOrderLabel({ name: "  ", id: "wo-1" })).toBe("wo-1");
        expect(workOrderLabel({ id: "wo-1" }, "given")).toBe("given");
        expect(workOrderLabel(null, "wo-2")).toBe("wo-2");
        expect(workOrderLabel({ serialNumber: "1042", name: "Intake" })).toBe("Intake");
    });
});
