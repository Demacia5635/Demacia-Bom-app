import { describe, expect, it } from "vitest";
import { revisionLabel, revisionTag } from "../../../web/util/partRevision";

describe("revisionLabel", () => {
  it("shows the server's number", () => {
    expect(revisionLabel({ revision: 3 })).toBe("3");
    expect(revisionLabel({ revision: 1, partType: "regular" })).toBe("1");
  });

  it("shows an old manual text as it is", () => {
    expect(revisionLabel({ revision: " B " })).toBe("B");
  });

  it("is 1 for a made part with no revision yet (the server counts it as 1)", () => {
    expect(revisionLabel({})).toBe("1");
    expect(revisionLabel({ revision: "" })).toBe("1");
    expect(revisionLabel({ revision: null })).toBe("1");
  });

  it("is a dash for bought items: part type Standard or Purchased (older records: Standard Content)", () => {
    expect(revisionLabel({ partType: "standard" })).toBe("—");
    expect(revisionLabel({ partType: "purchased", revision: 2 })).toBe("—");
    expect(revisionLabel({ isStandardContent: true })).toBe("—");
    expect(revisionLabel({ partType: "regular", isStandardContent: true, revision: 2 })).toBe("2");
  });

  it("is blank with no record", () => {
    expect(revisionLabel(null)).toBe("");
  });
});

describe("revisionTag", () => {
  it("is 'Rev N', or nothing for bought items", () => {
    expect(revisionTag({ revision: 3 })).toBe("Rev 3");
    expect(revisionTag({})).toBe("Rev 1");
    expect(revisionTag({ partType: "purchased" })).toBe("");
  });
});
