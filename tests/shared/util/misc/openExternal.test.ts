import { describe, expect, it } from "vitest";
import { safeExternalUrl, safeOnshapeUrl } from "../../../../shared/util/misc/openExternal";

describe("safeOnshapeUrl", () => {
  it("allows https on onshape.com and its subdomains", () => {
    expect(safeOnshapeUrl("https://cad.onshape.com/documents/abc/w/1/e/2")).toBe("https://cad.onshape.com/documents/abc/w/1/e/2");
    expect(safeOnshapeUrl("https://demacia.onshape.com/documents/x")).toBe("https://demacia.onshape.com/documents/x");
    expect(safeOnshapeUrl("https://onshape.com/")).toBe("https://onshape.com/");
  });

  it("refuses other schemes and look-alike hosts", () => {
    expect(safeOnshapeUrl("http://cad.onshape.com/documents/x")).toBeNull();
    expect(safeOnshapeUrl("javascript:alert(1)")).toBeNull();
    expect(safeOnshapeUrl("https://evil.com/cad.onshape.com")).toBeNull();
    expect(safeOnshapeUrl("https://cad.onshape.com.evil.com/x")).toBeNull();
    expect(safeOnshapeUrl("https://notonshape.com/x")).toBeNull();
    expect(safeOnshapeUrl("")).toBeNull();
    expect(safeOnshapeUrl(undefined)).toBeNull();
    expect(safeOnshapeUrl("not a url")).toBeNull();
  });
});

describe("safeExternalUrl", () => {
  it("allows http(s) only", () => {
    expect(safeExternalUrl("https://example.com/a")).toBe("https://example.com/a");
    expect(safeExternalUrl("http://example.com/")).toBe("http://example.com/");
    expect(safeExternalUrl("javascript:alert(1)")).toBeNull();
    expect(safeExternalUrl("data:text/html,<b>x</b>")).toBeNull();
    expect(safeExternalUrl(null)).toBeNull();
  });
});
