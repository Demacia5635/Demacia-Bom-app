import { describe, expect, it, vi } from "vitest";

/**
 * Every Onshape request the hosted panel makes today, built by the panel's
 * OWN functions (not hand-written paths or bodies), sent through the real
 * bridge client to a fake shell page that runs the shell's real
 * forwardOnshapeRequest (the allow-list). None may be refused: the 6.0.0
 * shell is frozen, so a mismatch found after release could never be fixed.
 * (A metadata write was refused in the first live publish; this catches it.)
 */
vi.stubEnv("VITE_PANEL_HOSTED", "1");

const D = "a".repeat(24);
const W = "b".repeat(24);
const E = "c".repeat(24);
const MV = "d".repeat(24);

/** What the fake Onshape answers (enough for each builder to finish). */
function onshapeReply(url: URL): unknown {
  const p = url.pathname;
  if (p.endsWith("/currentmicroversion")) return { microversion: MV };
  if (p.endsWith("/elements")) return [{ id: E, elementType: "ASSEMBLY", microversionId: MV }];
  if (p.endsWith("/shadedviews")) return { images: ["iVBORw0KGgo="] };
  if (p.startsWith("/api/teams")) return { items: [{ id: "6673e44f1b37244a3a110249" }] };
  if (p.includes("/metadata/") && !p.includes("/p/"))
    return { properties: [{ propertyId: "57f3fb8efa3416c06701d60d", name: "Name" }, { propertyId: "57f3fb8efa3416c06701d60f", name: "Part number" }] };
  if (p.endsWith("/bom")) return { bomTable: { id: "t", items: [] } };
  return {};
}

const forwarded: { method: string; path: string; body?: unknown }[] = [];
const refused: { path: string; code: string; message: string }[] = [];

vi.stubGlobal("addEventListener", () => {}); // telemetry.ts listens for the page closing
vi.stubGlobal("chrome", { cookies: { get: async () => ({ value: "xsrf" }) } });
vi.stubGlobal("fetch", async (url: string, init: { method: string }) => {
  const u = new URL(url);
  const bytes = new TextEncoder().encode(JSON.stringify(onshapeReply(u)));
  return {
    url,
    status: 200,
    ok: true,
    headers: new Headers({ "Content-Type": init.method === "GET" && /stl|parasolid/.test(u.pathname) ? "application/octet-stream" : "application/json" }),
    arrayBuffer: async () => bytes.buffer,
  };
});

const listeners = new Set<(event: unknown) => void>();
const { SHELL_ORIGIN, WELCOME, PROTOCOL_1_FEATURES } = await import("../../../../extension/common/bridge/protocol");
const { BridgeError, forwardOnshapeRequest } = await import("../../../../extension/chrome/shell/onshapeRequest");

const shellPage = {
  postMessage(message: { type?: string }) {
    if (message?.type !== "demacia-bom:hello") return;
    const channel = new MessageChannel();
    channel.port1.onmessage = async (event: MessageEvent) => {
      const request = event.data as { id: number; method: "GET" | "POST"; path: string; body?: unknown; accept?: "json" | "binary" };
      forwarded.push({ method: request.method, path: request.path, body: request.body });
      try {
        const reply = await forwardOnshapeRequest("https://cad.onshape.com", request);
        channel.port1.postMessage({ id: request.id, ok: true, ...reply }, [reply.body]);
      } catch (err) {
        const e = err instanceof BridgeError ? err : new BridgeError("NETWORK", String(err));
        refused.push({ path: request.path, code: e.code, message: e.message });
        channel.port1.postMessage({ id: request.id, ok: false, error: { code: e.code, message: e.message } });
      }
    };
    const welcome = { type: WELCOME, protocol: 1, features: [...PROTOCOL_1_FEATURES], shellVersion: "6.0.0", browser: "chrome", tabId: 1 };
    queueMicrotask(() => listeners.forEach((l) => l({ origin: SHELL_ORIGIN, source: shellPage, data: welcome, ports: [channel.port2] })));
  },
};
vi.stubGlobal("window", {
  parent: shellPage,
  location: { hostname: "demacia5635.github.io", href: "https://demacia5635.github.io/Demacia-Bom-app/panel/" },
  addEventListener: (type: string, l: (event: unknown) => void) => type === "message" && listeners.add(l),
  removeEventListener: (_type: string, l: (event: unknown) => void) => listeners.delete(l),
});
vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} });

const onshape = await import("../../../../extension/panel/onshape/onshapeDirect");
const { readGeometryHash } = await import("../../../../extension/panel/bom/load/geometryHash");
const { isDemaciaTeamMember } = await import("../../../../extension/panel/signIn/teamCheck");
const { readTabKind } = await import("../../../../extension/panel/app/tabType");
const { fetchOnshapeImage } = await import("../../../../shared/util/parts/images");
const { writeNumber } = await import("../../../../extension/panel/partStudio/onshapeNumbers");

const key = { documentID: D, wvmType: "w", wvmID: W, elementID: E };
/** Part IDs as Onshape gives them, including one with a slash. */
const PARTS = ["JHD", "J/D"];
const CONFIG = "Size=Big;Length=0.5 m";
/** A configuration with the characters encodeURIComponent leaves as they are (a REV kit's, 2026-12-07). */
const ODD_CONFIG = `Ratio=3:1;Output=1/2" Hex (Bore);Brake='Yes'!`;

const calls: [string, () => Promise<unknown>][] = [
  ["the BOM", () => onshape.getBom(key)],
  ["the BOM, one level", () => onshape.getBom(key, false)],
  // A configured sub-assembly's items, in its instance's configuration (2026-12-07).
  ["a sub-assembly's BOM (configured)", () => onshape.getBom(key, false, CONFIG)],
  ["a sub-assembly's BOM (configured, ( ) ! ' \" in it)", () => onshape.getBom(key, false, ODD_CONFIG)],
  ["element metadata", () => onshape.getElementMetadata(key)],
  ["write element metadata (Publish)", () => onshape.updateElementMetadata(key, { Name: "Robot" })],
  // Publish BOM writes the top assembly's own number (2026-12-22): one element write, no /p/.
  ["write the top assembly's number (Publish)", () => onshape.updateElementMetadata(key, { "part number": "9901-1000" })],
  ["document elements (microversions)", () => onshape.getElementMicroversions(D, W)],
  ["current microversion", () => onshape.getCurrentMicroversion(D, W)],
  ["assembly picture (Publish)", () => onshape.getElementThumbnail(key)],
  ["the signed-in user", () => onshape.onshapeJson("/users/sessioninfo")],
  ["team check", () => isDemaciaTeamMember("u1")],
  ["tab type", () => readTabKind({ server: "https://cad.onshape.com", documentId: D, wvmType: "w", wvmId: W, elementId: E, configuration: null })],
  ["assembly image", () => fetchOnshapeImage(onshape.assemblyShadedViewUrl(key), () => true)],
  // The Part Studio view (2026-12-06): its parts, their masses, its name.
  ["Part Studio parts", () => onshape.getPartStudioParts(key)],
  ["Part Studio parts (configured)", () => onshape.getPartStudioParts(key, CONFIG)],
  ["Part Studio masses", () => onshape.getPartMassesKg(key, PARTS)],
  ["Part Studio masses (configured)", () => onshape.getPartMassesKg(key, PARTS, CONFIG)],
  ["Part Studio name", () => onshape.onshapeJson(`/v9/documents/d/${D}/w/${W}/elements?elementId=${E}`)],
];
for (const part of PARTS) {
  for (const config of [undefined, CONFIG, ODD_CONFIG]) {
    const tag = `${part}${config ? " (configured)" : ""}`;
    calls.push(
      [`write part metadata ${tag} (Publish)`, () => onshape.updatePartMetadata(key, part, { name: "Plate", catalogNumber: "9901-001", description: "x", material: "ignored" })],
      [`part picture ${tag} (Publish)`, () => onshape.getPartThumbnail(key, part, config)],
      [`bounding box ${tag}`, () => onshape.getPartBoundingBox(key, part, config)],
      [`STL ${tag}`, () => onshape.exportPartStl(key, part, config)],
      [`Parasolid ${tag}`, () => onshape.exportPartParasolid(key, part, config)],
      [`part image ${tag}`, () => fetchOnshapeImage(onshape.shadedViewUrl(key, part, config), () => true)],
      [
        `geometry hash ${tag}`,
        () =>
          readGeometryHash({ ...key, entityID: part, configuration: config ?? "" } as never, async () => ({ wvmType: "m", wvmID: MV })),
      ]
    );
  }
}

// The Part Studio page writes a card's number to Onshape right away (2026-12-22): its own function, its own route.
for (const part of PARTS) {
  const row = { documentID: D, wvmType: "w", wvmID: W, elementID: E, entityID: part, loaded: { catalogNumber: "" } };
  calls.push([`write a Part Studio part's number ${part} (right away)`, () => writeNumber(row as never, "9901-0101", () => true, onshape.updatePartMetadata)]);
}

describe("every Onshape request the hosted panel makes passes the 6.0.0 shell's allow-list", () => {
  it.each(calls)("%s", async (_name, call) => {
    refused.length = 0;
    await expect(call()).resolves.not.toBeUndefined();
    expect(refused).toEqual([]);
  });

  it("really went through the shell, writes included", () => {
    expect(forwarded.length).toBeGreaterThanOrEqual(calls.length);
    const writes = forwarded.filter((r) => r.method === "POST");
    expect(writes.length).toBe(2 + PARTS.length * 4);
    // A Part Studio number: the part's own route, a metadata-part body holding only Part number.
    const numbers = writes.filter((w) => JSON.stringify(w.body).includes("9901-0101"));
    expect(numbers.map((w) => w.body)).toEqual(PARTS.map((p) => ({ jsonType: "metadata-part", partId: p, properties: [{ propertyId: "57f3fb8efa3416c06701d60f", value: "9901-0101" }] })));
    for (const w of numbers) expect(w.path).toMatch(new RegExp(`^/api/metadata/d/${D}/w/${W}/e/${E}/p/[^/]+$`));
    // The top assembly's number: the element route (no /p/), Part number only.
    const top = writes.filter((w) => !w.path.includes("/p/") && JSON.stringify(w.body).includes("9901-1000"));
    expect(top).toEqual([{ method: "POST", path: `/api/metadata/d/${D}/w/${W}/e/${E}`, body: { properties: [{ propertyId: "57f3fb8efa3416c06701d60f", value: "9901-1000" }] } }]);
    // The real part write body (not a hand-written one) is what passed.
    expect(writes.some((w) => (w.body as { jsonType?: string }).jsonType === "metadata-part")).toBe(true);
  });

  it("STL is exported in millimetres (Onshape's default is inch)", () => {
    const stl = forwarded.filter((r) => /\/stl\?/.test(r.path));
    expect(stl.length).toBe(PARTS.length * 3);
    for (const r of stl) {
      const query = new URLSearchParams(r.path.split("?")[1]);
      expect(query.get("units")).toBe("millimeter");
      expect(query.get("mode")).toBe("binary");
    }
  });
});
