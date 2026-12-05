import { describe, expect, it } from "vitest";
import { checkOnshapeRequest, isAllowedTabUrl, isOnshapeResponseUrl, isOnshapeServer, onshapeUrl } from "../../../../extension/common/bridge/allowList";
import { createRateLimiter } from "../../../../extension/common/bridge/rateLimit";

const D = "a".repeat(24);
const W = "b".repeat(24);
const E = "c".repeat(24);
const el = `d/${D}/w/${W}/e/${E}`;
const ok = (method: string, path: string, body?: unknown) => checkOnshapeRequest(method, path, body).ok;

describe("the shell's Onshape allow-list", () => {
  it("allows every read the panel makes today", () => {
    const reads = [
      `/api/assemblies/${el}/bom?multiLevel=true&indented=true`,
      `/api/metadata/${el}`,
      `/api/metadata/${el}/p/J%2FD`,
      `/api/v9/documents/d/${D}/w/${W}/elements`,
      `/api/v9/documents/d/${D}/w/${W}/elements?elementId=${E}`,
      `/api/v9/documents/d/${D}/w/${W}/currentmicroversion`,
      `/api/thumbnails/${el}/s/300x300`,
      `/api/thumbnails/${el}/p/JHD/s/300x300`,
      `/api/v9/parts/${el}/partid/JHD/shadedviews?viewMatrix=isometric&outputHeight=120&outputWidth=120&pixelSize=0`,
      `/api/v9/assemblies/${el}/shadedviews?viewMatrix=isometric`,
      `/api/parts/${el}/partid/JHD/boundingboxes?configuration=Size%3DBig`,
      `/api/parts/${el}/partid/JHD/stl?units=meter&mode=binary`,
      `/api/parts/${el}/partid/JHD/parasolid`,
      `/api/v9/parts/d/${D}/m/${W}/e/${E}/partid/JHD/bodydetails`,
      "/api/users/sessioninfo",
      "/api/teams?limit=100",
      "/api/v6/teams?offset=100&limit=100",
    ];
    for (const path of reads) expect(ok("GET", path), path).toBe(true);
  });

  it("allows the Part Studio reads #2 will need, in versions too", () => {
    for (const path of [
      `/api/parts/${el}`,
      `/api/v9/partstudios/d/${D}/v/${W}/e/${E}/massproperties?massAsGroup=false`,
      `/api/partstudios/${el}/features`,
      `/api/v9/documents/d/${D}/v/${W}/elements`,
      `/api/documents/${D}`,
    ]) {
      expect(ok("GET", path), path).toBe(true);
    }
  });

  it("allows only metadata writes, in a workspace, with a properties body", () => {
    const body = { properties: [{ propertyId: "57f3fb8efa3416c06701d60d", value: "Plate" }] };
    expect(ok("POST", `/api/metadata/${el}/p/JHD`, body)).toBe(true);
    expect(ok("POST", `/api/metadata/${el}`, body)).toBe(true);
    // Not in a version, not another body, not any other write.
    expect(ok("POST", `/api/metadata/d/${D}/v/${W}/e/${E}/p/JHD`, body)).toBe(false);
    expect(ok("POST", `/api/metadata/${el}/p/JHD`, { properties: body.properties, extra: 1 })).toBe(false);
    expect(ok("POST", `/api/metadata/${el}/p/JHD`, { properties: [{ value: "x" }] })).toBe(false);
    expect(ok("POST", `/api/assemblies/${el}/instances`, {})).toBe(false);
    expect(ok("POST", `/api/partstudios/${el}/features`, {})).toBe(false);
  });

  it("allows Onshape's documented metadata body shapes, and nothing more", () => {
    const properties = [{ propertyId: "57f3fb8efa3416c06701d60d", value: "Plate" }];
    // A part: what updatePartMetadata sends (its own partId, decoded).
    expect(ok("POST", `/api/metadata/${el}/p/J%2FD`, { jsonType: "metadata-part", partId: "J/D", properties })).toBe(true);
    expect(ok("POST", `/api/metadata/${el}/p/JHD`, { jsonType: "metadata-part", partId: "OTHER", properties })).toBe(false);
    expect(ok("POST", `/api/metadata/${el}/p/JHD`, { jsonType: "metadata-element", properties })).toBe(false);
    expect(ok("POST", `/api/metadata/${el}/p/JHD`, { jsonType: "metadata-part", partId: "JHD", properties, href: "x" })).toBe(false);
    // An element.
    expect(ok("POST", `/api/metadata/${el}`, { jsonType: "metadata-element", properties })).toBe(true);
    expect(ok("POST", `/api/metadata/${el}`, { jsonType: "metadata-part", properties })).toBe(false);
    expect(ok("POST", `/api/metadata/${el}`, { properties: Array(201).fill(properties[0]) })).toBe(false);
    // The batch form: items in this same element only.
    const href = (path: string) => `https://cad.onshape.com/api/v9${path}`;
    const batch = (h: string) => ({ jsonType: "metadata-update", items: [{ href: h, properties }] });
    expect(ok("POST", `/api/metadata/${el}`, batch(href(`/metadata/${el}/p/J%2FD`)))).toBe(true);
    expect(ok("POST", `/api/metadata/${el}`, batch(href(`/metadata/${el}`)))).toBe(true);
    expect(ok("POST", `/api/metadata/${el}`, batch(href(`/metadata/d/${D}/w/${W}/e/${"e".repeat(24)}/p/JHD`)))).toBe(false); // another element
    expect(ok("POST", `/api/metadata/${el}`, batch(`https://evil.example/api/metadata/${el}/p/JHD`))).toBe(false);
    expect(ok("POST", `/api/metadata/${el}`, batch(`${href(`/metadata/${el}/p/JHD`)}?x=1`))).toBe(false);
    expect(ok("POST", `/api/metadata/${el}`, batch(href(`/metadata/${el}/p/%2e%2e`)))).toBe(false);
    expect(ok("POST", `/api/metadata/${el}`, { jsonType: "metadata-update", items: [{ href: href(`/metadata/${el}/p/JHD`), properties, extra: 1 }] })).toBe(false);
    expect(ok("POST", `/api/metadata/${el}/p/JHD`, batch(href(`/metadata/${el}/p/JHD`)))).toBe(false); // the batch form is per element
  });

  it("refuses everything else", () => {
    for (const [method, path] of [
      ["DELETE", `/api/metadata/${el}`],
      ["PUT", `/api/metadata/${el}`],
      ["GET", `/api/documents/${D}/shares`],
      ["GET", `/api/documents/d/${D}/w/${W}/versions`],
      ["GET", `/api/users/${D}`],
      ["GET", `/api/companies`],
      ["GET", `/api/assemblies/d/notanid/w/${W}/e/${E}/bom`],
      ["GET", `/api/assemblies/d/${D}/x/${W}/e/${E}/bom`],
      ["GET", `/api/assemblies/${el}/../../../documents/${D}/shares`],
      ["GET", `//evil.example/api/users/sessioninfo`],
      ["GET", `/api/users/sessioninfo#x`],
      ["GET", `https://evil.example/api/users/sessioninfo`],
      ["GET", `/apiusers/sessioninfo`],
      ["GET", `/api/users/sessioninfo?a=<script>`],
    ] as const) {
      expect(ok(method, path), `${method} ${path}`).toBe(false);
    }
  });

  it("refuses encoded dot segments, slashes and backslashes (no way out of a family)", () => {
    const body = { properties: [{ propertyId: "x", value: "y" }] };
    for (const seg of ["%2e%2e", "%2E%2e", ".%2e", "%2e.", "%2e", "%2f", "%2F", "%5c", "%5C", "..", "."]) {
      const escape = `/api/assemblies/${el}/${seg}/${seg}/${seg}/${seg}/${seg}/${seg}/users/sessioninfo`;
      expect(ok("GET", escape), escape).toBe(false);
    }
    for (const pid of ["%2e%2e", "%2E%2E", ".%2e", "%2e.", "..", "a%5cb"]) {
      expect(ok("GET", `/api/metadata/${el}/p/${pid}`), pid).toBe(false);
      expect(ok("POST", `/api/metadata/${el}/p/${pid}`, body), pid).toBe(false);
    }
    // A part ID with a slash, encoded, still passes (parts like "J/D").
    expect(ok("GET", `/api/metadata/${el}/p/J%2FD`)).toBe(true);
    expect(ok("GET", `/api/parts/${el}/partid/J%2FD/stl?units=meter`)).toBe(true);
    expect(ok("POST", `/api/metadata/${el}/p/R%2FHD`, body)).toBe(true);
  });

  it("builds the URL only when nothing would change it, and checks where a redirect went", () => {
    const server = "https://cad.onshape.com";
    expect(onshapeUrl(server, `/api/metadata/${el}/p/J%2FD`)).toBe(`${server}/api/metadata/${el}/p/J%2FD`);
    expect(onshapeUrl(server, "/api/users/sessioninfo?x=1")).toBe(`${server}/api/users/sessioninfo?x=1`);
    expect(onshapeUrl(server, `/api/assemblies/${el}/%2e%2e/x`)).toBeNull();
    expect(onshapeUrl(server, "/api/../x")).toBeNull();
    expect(onshapeUrl("https://evil.example", "/api/users/sessioninfo")).toBeNull();
    expect(isOnshapeResponseUrl("https://cad-euw1.onshape.com/api/x")).toBe(true);
    expect(isOnshapeResponseUrl("https://evil.example/api/x")).toBe(false);
  });

  it("opens only our website, Onshape and Google Drive links", () => {
    const site = "https://demacia5635.github.io";
    expect(isAllowedTabUrl("https://demacia5635.github.io/Demacia-Bom-app/#/bom/x", site)).toBe(true);
    expect(isAllowedTabUrl("https://cad.onshape.com/documents/x", site)).toBe(true);
    expect(isAllowedTabUrl("https://drive.google.com/drive/folders/x", site)).toBe(true);
    expect(isAllowedTabUrl("http://cad.onshape.com/", site)).toBe(false);
    expect(isAllowedTabUrl("https://evil.example/", site)).toBe(false);
    expect(isAllowedTabUrl("https://onshape.com.evil.example/", site)).toBe(false);
    expect(isAllowedTabUrl("javascript:alert(1)", site)).toBe(false);
  });

  it("knows an Onshape server", () => {
    expect(isOnshapeServer("https://cad.onshape.com")).toBe(true);
    expect(isOnshapeServer("https://acme.onshape.com")).toBe(true);
    expect(isOnshapeServer("https://cad.onshape.com.evil.example")).toBe(false);
    expect(isOnshapeServer("http://cad.onshape.com")).toBe(false);
  });
});

describe("the shell's rate limit", () => {
  it("allows a burst, then about perMinute a minute", () => {
    let t = 0;
    const limit = createRateLimiter(300, 60, () => t);
    for (let i = 0; i < 60; i++) expect(limit.take()).toBe(true);
    expect(limit.take()).toBe(false);
    t += 1000; // 1 s = 5 more
    for (let i = 0; i < 5; i++) expect(limit.take()).toBe(true);
    expect(limit.take()).toBe(false);
  });
});
