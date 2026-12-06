import { describe, expect, it } from "vitest";
import { DRIVE_FILE_ID, isAllowedImageValue, isDataImage } from "../../../../shared/util/parts/imageSources";

describe("imageSources (security review L9)", () => {
    it("Drive file IDs: 10-200 letters, digits, _ and -", () => {
        expect(DRIVE_FILE_ID.test("1AbC-dEf_GhIjKlMnOpQrStUvWxYz012")).toBe(true);
        expect(DRIVE_FILE_ID.test("short_id")).toBe(false);
        expect(DRIVE_FILE_ID.test("x".repeat(201))).toBe(false);
        expect(DRIVE_FILE_ID.test("has/slash/abcdef")).toBe(false);
    });
    it("data images: png, jpeg, gif, webp in base64 only", () => {
        for (const type of ["png", "jpeg", "gif", "webp"]) expect(isDataImage(`data:image/${type};base64,AAAA`)).toBe(true);
        expect(isDataImage("data:image/svg+xml;base64,PHN2Zz4=")).toBe(false);
        expect(isDataImage("data:image/png,rawtext")).toBe(false);
        expect(isDataImage("data:text/html;base64,AAAA")).toBe(false);
        expect(isDataImage("data:image/png;base64,AA AA")).toBe(false);
    });
    it("allowed values: empty, a Drive ID or a data image; never a URL or a path", () => {
        for (const v of [undefined, null, "", "1AbCdEfGhIjKlMnOp", "data:image/png;base64,AAAA"]) expect(isAllowedImageValue(v)).toBe(true);
        for (const v of ["https://example.com/a.png", "http://x/y", "//example.com/a.png", "/api/drive/file/id/abcdefghijkl", "javascript:alert(1)", 1234567890, {}])
            expect(isAllowedImageValue(v)).toBe(false);
    });
});
