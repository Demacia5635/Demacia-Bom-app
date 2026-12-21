import { describe, expect, it } from "vitest";
import { onshapeLinkFor } from "../../../web/util/onshapeLink";

describe("onshapeLinkFor", () => {
  it("has no link for bought items (part type Standard or Purchased; older records: Standard Content)", () => {
    expect(onshapeLinkFor({ onshapeURL: "https://cad.onshape.com/documents/a", isStandardContent: true })).toBeNull();
    expect(onshapeLinkFor({ onshapeURL: "https://cad.onshape.com/documents/a", partType: "standard" })).toBeNull();
    expect(onshapeLinkFor({ onshapeURL: "https://cad.onshape.com/documents/a", partType: "purchased" })).toBeNull();
    expect(onshapeLinkFor({ onshapeURL: "https://cad.onshape.com/documents/a", partType: "regular" })).toBe("https://cad.onshape.com/documents/a");
  });

  it("uses the saved link, or builds one from the Onshape IDs", () => {
    expect(onshapeLinkFor({ onshapeURL: "https://cad.onshape.com/documents/a/w/b/e/c" })).toBe("https://cad.onshape.com/documents/a/w/b/e/c");
    expect(onshapeLinkFor({ documentID: "d", wvmType: "v", wvmID: "v1", elementID: "e1" })).toBe("https://cad.onshape.com/documents/d/v/v1/e/e1");
  });

  it("refuses unsafe links and records without any", () => {
    expect(onshapeLinkFor({ onshapeURL: "javascript:alert(1)" })).toBeNull();
    expect(onshapeLinkFor({})).toBeNull();
    expect(onshapeLinkFor(null)).toBeNull();
  });
});
