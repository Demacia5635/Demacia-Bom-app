import { afterEach, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { recordImageSrc } from "../../../../shared/util/parts/recordImage";
import { fetchImageBlob, isOnshapeApiUrl, publicDriveImageUrl } from "../../../../shared/util/parts/images";
import { AuthenticatedImage } from "../../../../shared/components/AuthenticatedImage";
import { BACKEND_HOST } from "../../../../src/util/backendHost";

const DRIVE_ID = "1AbCdEfGhIjKlMnOpQrStUvWxYz012345";
const PNG = "data:image/png;base64,iVBORw0KGgo=";

describe("recordImageSrc: only Drive IDs and data images (L9)", () => {
  it("shows a Drive file ID through our proxy", () => {
    expect(recordImageSrc({ avatarID: DRIVE_ID })).toBe(`/api/drive/file/id/${DRIVE_ID}`);
    expect(recordImageSrc({ driveFileId: DRIVE_ID, avatarID: "ignored" })).toBe(`/api/drive/file/id/${DRIVE_ID}`);
  });

  it("keeps an inline raster data image", () => {
    expect(recordImageSrc({ avatarID: PNG })).toBe(PNG);
  });

  it("never passes on a URL, a path or another data: type", () => {
    for (const value of ["https://evil.example/x.png", "http://evil.example/api/drive/file/id/abc", "//evil.example/x", "/api/users", "data:image/svg+xml;base64,PHN2Zz4=", "data:text/html,hi", "javascript:alert(1)"]) {
      expect(recordImageSrc({ avatarID: value })).toBe("");
      expect(recordImageSrc({ imageUrl: value })).toBe("");
      expect(recordImageSrc({ thumbnailURL: value })).toBe("");
    }
  });

  it("is empty when nothing is stored", () => {
    expect(recordImageSrc(null)).toBe("");
    expect(recordImageSrc({ avatarID: "  " })).toBe("");
  });
});

describe("publicDriveImageUrl: our server only", () => {
  it("accepts our proxy, relative or on our host", () => {
    expect(publicDriveImageUrl(`/api/drive/file/id/${DRIVE_ID}`)).toBe(`${BACKEND_HOST}/api/drive/file/id/${DRIVE_ID}`);
    expect(publicDriveImageUrl(`${BACKEND_HOST}/api/drive/file/id/${DRIVE_ID}`)).toBe(`${BACKEND_HOST}/api/drive/file/id/${DRIVE_ID}`);
  });

  it("refuses the same path on another host", () => {
    expect(publicDriveImageUrl(`https://evil.example/api/drive/file/id/${DRIVE_ID}`)).toBeNull();
    expect(publicDriveImageUrl(`${BACKEND_HOST}.evil.example/api/drive/file/id/${DRIVE_ID}`)).toBeNull();
    expect(publicDriveImageUrl(`${BACKEND_HOST}/api/users`)).toBeNull();
  });
});

describe("fetchImageBlob: no secret, nothing foreign", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("loads our proxy without the client secret", async () => {
    const fetchMock = vi.fn(async (..._args: unknown[]) => new Response(new Uint8Array([1, 2, 3]), { headers: { "content-type": "image/png" } }));
    vi.stubGlobal("fetch", fetchMock);
    await fetchImageBlob(`/api/drive/file/id/${DRIVE_ID}`);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe(`${BACKEND_HOST}/api/drive/file/id/${DRIVE_ID}`);
    expect(fetchMock.mock.calls[0][1]).toBeUndefined();
  });

  it("fetches nothing for another host", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(fetchImageBlob("https://evil.example/x.png")).rejects.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe("AuthenticatedImage", () => {
  const render = (src: string) => renderToStaticMarkup(createElement(AuthenticatedImage, { src, alt: "" }));

  it("shows the placeholder for a foreign URL", () => {
    expect(render("https://evil.example/x.png")).toContain("No image");
    expect(render("data:image/svg+xml;base64,PHN2Zz4=")).toContain("No image");
  });

  it("shows our proxy and data images directly", () => {
    expect(render(`/api/drive/file/id/${DRIVE_ID}`)).toContain(`src="${BACKEND_HOST}/api/drive/file/id/${DRIVE_ID}"`);
    expect(render(PNG)).toContain(`src="${PNG}"`);
  });
});

describe("isOnshapeApiUrl: the real host, parsed", () => {
  it("accepts Onshape API URLs, enterprise subdomains included", () => {
    expect(isOnshapeApiUrl("https://cad.onshape.com/api/v9/assemblies/d/1/w/2/e/3/shadedviews?outputHeight=120")).toBe(true);
    expect(isOnshapeApiUrl("https://acme.onshape.com/api/thumbnails/d/1/w/2/e/3/s/300x300")).toBe(true);
    expect(isOnshapeApiUrl("https://onshape.com/api/x")).toBe(true);
  });

  it("refuses look-alikes", () => {
    for (const url of [
      "https://evil.example?.onshape.com/api/",
      "https://evil.example#.onshape.com/api/",
      "https://cad.onshape.com@evil.example/api/",
      "https://user:pass@cad.onshape.com/api/x",
      "https://user@cad.onshape.com/api/x",
      "http://cad.onshape.com/api/x",
      "https://cad.onshape.com.evil.example/api/x",
      "https://evilonshape.com/api/x",
      "https://cad.onshape.com/notapi/x",
      "https://evil.example/x.onshape.com/api/",
      "not a url",
    ]) {
      expect(isOnshapeApiUrl(url), url).toBe(false);
    }
  });

  it("makes AuthenticatedImage show the placeholder for a look-alike", () => {
    expect(renderToStaticMarkup(createElement(AuthenticatedImage, { src: "https://evil.example?.onshape.com/api/", alt: "" }))).toContain("No image");
  });
});
