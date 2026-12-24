import { describe, expect, it } from "vitest";

// Every size of a configured part is its own record (2026-12-24): an M5 and an
// M10 nut from one library part used to share one, mixing names, masses and counts.
(globalThis as { addEventListener?: unknown }).addEventListener ??= () => {};
const { configTag, configurationForServer, normalizeConfiguration, partRecordId, recordId } = await import("../../../../../extension/panel/bom/models/onshapeKeys");
const { acceptsRecord } = await import("../../../../../extension/panel/bom/load/partResolver");
const { migrateTo15 } = await import("../../../../../extension/panel/bom/load/treeCache");
const { testRow } = await import("../rows/testRows");

const key = { documentID: "d".repeat(24), wvmType: "v", wvmID: "v".repeat(24), elementID: "e".repeat(24) };
const M5 = "MinorDiameter=0.005 m;Pitch=0.0008 m";
const M10 = "MinorDiameter=0.01 m;Pitch=0.0015 m";
const same = (a?: string, b?: string) => !!a && a === b;

describe("a configured part's record id", () => {
  it("adds the configuration's tag; an unconfigured part keeps its old id", () => {
    expect(partRecordId(key, "JHD", "")).toBe(recordId(key, "JHD"));
    expect(partRecordId(key, "JHD", "default")).toBe(recordId(key, "JHD"));
    expect(partRecordId(key, "JHD", M5)).toBe(recordId(key, "JHD") + configTag(M5));
    expect(partRecordId(key, "JHD", M5)).not.toBe(partRecordId(key, "JHD", M10));
    expect(partRecordId(key, "JHD", M5)).toMatch(/^[A-Za-z0-9_]+$/);
  });
  it("gives the same id for the same configuration however it's written", () => {
    expect(normalizeConfiguration("Pitch=0.0008 m;MinorDiameter=0.005 m")).toBe(M5);
    expect(normalizeConfiguration(" MinorDiameter%3D0.005%20m%3BPitch%3D0.0008%20m ")).toBe(M5);
    expect(normalizeConfiguration("Default")).toBe("");
    expect(normalizeConfiguration(undefined)).toBe("");
    expect(normalizeConfiguration("%E0%A4%A")).toBe("%E0%A4%A"); // not decodable: kept as it is
  });
});

describe("Onshape's base64 configuration (as the BOM gives it)", () => {
  // base64 of "%40scp=MinorDiameter%3D0.005%20m;Pitch=0.0008%20m", and of the same in the other order.
  const raw = "JTQwc2NwPU1pbm9yRGlhbWV0ZXIlM0QwLjAwNSUyMG07UGl0Y2g9MC4wMDA4JTIwbQ==";
  const reordered = "UGl0Y2g9MC4wMDA4JTIwbTslNDBzY3A9TWlub3JEaWFtZXRlciUzRDAuMDA1JTIwbQ==";
  it("is decoded, percent-decoded and put in name order", () => {
    expect(normalizeConfiguration(raw)).toBe("@scp=MinorDiameter=0.005 m;Pitch=0.0008 m");
  });
  it("gives one text (and one record id) for one size, whichever order or form it comes in", () => {
    expect(normalizeConfiguration(reordered)).toBe(normalizeConfiguration(raw));
    expect(normalizeConfiguration("Pitch=0.0008%20m;%40scp=MinorDiameter%3D0.005%20m")).toBe(normalizeConfiguration(raw));
    expect(partRecordId(key, "JHD", reordered)).toBe(partRecordId(key, "JHD", raw));
    expect(configurationForServer(reordered)).toBe(configurationForServer(raw));
  });
  it("keeps two sizes apart", () => {
    const m10 = btoa("%40scp=MinorDiameter%3D0.01%20m;Pitch=0.0015%20m");
    expect(normalizeConfiguration(m10)).not.toBe(normalizeConfiguration(raw));
    expect(partRecordId(key, "JHD", m10)).not.toBe(partRecordId(key, "JHD", raw));
  });
  it("comes out far shorter than the base64 (so real sizes stay under the server's 500)", () => {
    const long = btoa(Array.from({ length: 12 }, (_, i) => `%40param${i}=Value%20number%20${i}%20mm`).join(";"));
    expect(long.length).toBeGreaterThan(500);
    expect(configurationForServer(long).startsWith("#")).toBe(false);
  });
  it("decodes it without its padding, URL-safe, or holding non-ASCII text, to the same text", () => {
    const text = "%40scp=Length%3D0.015%20m;Size=M4x0.7";
    const padded = btoa(text);
    expect(padded.endsWith("=")).toBe(true);
    const unpadded = padded.replace(/=+$/, "");
    const urlSafe = btoa("%40scp=a?b>c;Size=M5").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    expect(normalizeConfiguration(unpadded)).toBe(normalizeConfiguration(padded));
    expect(normalizeConfiguration(unpadded)).toBe("@scp=Length=0.015 m;Size=M4x0.7");
    expect(normalizeConfiguration(urlSafe)).toBe("@scp=a?b>c;Size=M5");
    const utf8 = btoa(String.fromCharCode(...new TextEncoder().encode("Size=M4 × 15;Length=15")));
    expect(normalizeConfiguration(utf8)).toBe("Length=15;Size=M4 × 15");
  });

  it("decodes the unpadded ones Onshape really sent (2714-0000, 6.6.11 stored them raw)", () => {
    // Countersunk M4x0.7 x 15, set screw M5x0.8 x 25, countersunk M5x0.8 x 15 (read by Serv, 2026-12-24).
    const real = [
      "JTQwc2NwPUdVSiUyQlhoUXdhRDFhNjVnOExrb2VEcEdIRktBeVFXJTJCaGF4TjkyTGt6VlVRJTNEO0Jhc2ljRGlhbWV0ZXI9MC4wMDQrbWV0ZXI7SGVhZERpYW1ldGVyPTAuMDA3NTMrbWV0ZXI7SGVhZEZpbGxldD0yLjBFLTQrbWV0ZXI7SGVhZEhlaWdodD0wLjAwMjQ4K21ldGVyO0hleEtleURlcHRoPTAuMDAxNSttZXRlcjtIZXhLZXlTaXplPTAuMDAyNSttZXRlcjtMZW5ndGg9MC4wMTUrbWV0ZXI7UGl0Y2g9Ny4wRS00K21ldGVyO1RocmVhZExlbmd0aD0wLjAxNSttZXRlcjtUcmlhbmdsZUhlaWdodD02LjA2MjE3NzhFLTQrbWV0ZXI",
      "JTQwc2NwPXJLY0MlMkJIeHglMkJvNWw0dkllUzRZZ1RIVzdvUTdLTWM2bHA1OFowJTJGc1dLdE0lM0Q7QmFzaWNEaWFtZXRlcj0wLjAwNSttZXRlcjtDb25lRGlhbWV0ZXI9MC4wMDEyNSttZXRlcjtMZW5ndGg9MC4wMjUrbWV0ZXI7TWlub3JEaWFtZXRlcj0wLjAwNDEzNDAwMDAwMDAwMDAwMDUrbWV0ZXI7UGl0Y2g9OC4wRS00K21ldGVyO1NvY2tldERlcHRoPTAuMDAzK21ldGVyO1NvY2tldFdpZHRoPTAuMDAyNSttZXRlcg",
      "JTQwc2NwPU9SWXUlMkJOVVdMUFhadyUyRmloaVFkRjF6b0h4RSUyQmtsZGtERmJOZm1valNGZ2MlM0Q7QmFzaWNEaWFtZXRlcj0wLjAwNSttZXRlcjtIZWFkRGlhbWV0ZXI9MC4wMDk0MyttZXRlcjtIZWFkRmlsbGV0PTIuMEUtNCttZXRlcjtIZWFkSGVpZ2h0PTAuMDAzMTAwMDAwMDAwMDAwMDAwMyttZXRlcjtIZXhLZXlEZXB0aD0wLjAwMTkrbWV0ZXI7SGV4S2V5U2l6ZT0wLjAwMyttZXRlcjtMZW5ndGg9MC4wMTUrbWV0ZXI7UGl0Y2g9OC4wRS00K21ldGVyO1RocmVhZExlbmd0aD0wLjAxNSttZXRlcjtUcmlhbmdsZUhlaWdodD02LjkyODIwMzJFLTQrbWV0ZXI",
    ];
    const texts = real.map(normalizeConfiguration);
    for (const [i, text] of texts.entries()) {
      expect(real[i].length % 4).not.toBe(0);
      expect(text.startsWith("@scp=")).toBe(true);
      expect(text).toContain("Length=0.0");
      expect(configurationForServer(real[i])).toBe(text); // under 500, sent as text
    }
    expect(texts[0]).toContain("BasicDiameter=0.004+meter");
    expect(new Set(texts).size).toBe(3);
  });

  it("leaves text that only looks like base64 as it is", () => {
    expect(normalizeConfiguration("abcd")).toBe("abcd"); // decodes to bytes, not name=value text
    expect(normalizeConfiguration("Size=M5")).toBe("Size=M5");
  });
});

describe("the configuration sent to the server (lookups and saves alike)", () => {
  it("is the normalised text when the server accepts it", () => {
    expect(configurationForServer(M5)).toBe(M5);
    expect(configurationForServer("default")).toBe("");
    expect(configurationForServer("x".repeat(500))).toBe("x".repeat(500));
  });
  it("is '#' + its tag when longer than 500 characters", () => {
    const long = `Size=${"x".repeat(600)}`;
    expect(configurationForServer(long)).toBe(`#${configTag(long)}`);
  });
  it("is '#' + its tag when a control character shows after decoding", () => {
    expect(configurationForServer("Size=M%0A5")).toBe(`#${configTag("Size=M\n5")}`);
    expect(configurationForServer("Size=M%7F5")).toBe(`#${configTag("Size=M\u007f5")}`);
    expect(configurationForServer("Size=M\t5")).toMatch(/^#_c[0-9a-f]{8}$/);
  });
  it("is '#' + its tag for C1 and bidi controls too, as the server refuses them", () => {
    for (const ch of ["\u0085", "\u009f", "\u200e", "\u200f", "\u202a", "\u202e", "\u2066", "\u2069"]) {
      const text = `Size=M${ch}5`;
      expect(configurationForServer(text)).toBe(`#${configTag(normalizeConfiguration(text))}`);
    }
    expect(configurationForServer("Size=M\u20225")).toBe("Size=M\u20225"); // a bullet is ordinary text
  });
  it("doesn't take base64 decoding to C1 or bidi controls as a configuration", () => {
    const b64 = (text: string) => btoa(String.fromCharCode(...new TextEncoder().encode(text)));
    for (const ch of ["\u0085", "\u200f", "\u202e", "\u2067"]) expect(normalizeConfiguration(b64(`Size=M${ch}5`))).toBe(b64(`Size=M${ch}5`));
    expect(normalizeConfiguration(b64("Size=M5"))).toBe("Size=M5");
  });
  it("never changes the record id, which comes from the configuration itself", () => {
    expect(partRecordId(key, "JHD", "Size=M%0A5")).toBe(recordId(key, "JHD") + configTag("Size=M\n5"));
  });
});

describe("a record found for a configured part", () => {
  const item = { key: partRecordId(key, "JHD", M5), configuration: M5 };
  it("is its own (same id), one found by its catalog number, or one saved with the same size", () => {
    expect(acceptsRecord({ id: item.key }, item, same)).toBe(true);
    expect(acceptsRecord({ id: "other", catalogNumber: "2714-0001" }, { ...item, catalogNumber: "2714-0001" }, same)).toBe(true);
    expect(acceptsRecord({ id: "other", onshapeID: { ...key, partID: "JHD", configuration: M5 } as never }, item, same)).toBe(true);
  });
  it("is never the record every size shared before, nor another size's", () => {
    expect(acceptsRecord({ id: recordId(key, "JHD"), onshapeID: { ...key, partID: "JHD" } }, item, same)).toBe(false);
    expect(acceptsRecord({ id: "other", onshapeID: { ...key, partID: "JHD", configuration: M10 } as never }, item, same)).toBe(false);
  });
  it("an unconfigured part takes what it always took", () => {
    expect(acceptsRecord({ id: "anything" }, { key: recordId(key, "JHD") }, same)).toBe(true);
  });
});

describe("a saved copy of the tree from before (version 14)", () => {
  it("gives a configured part its size's id, unlinked from the shared record, keeping its edits", () => {
    const old = testRow({
      ...key,
      id: recordId(key, "JHD"),
      entityID: "JHD",
      configuration: M10,
      source: "db",
      recordId: "shared",
      recordKey: "shared-key",
      dbUpdatedAt: "2026-12-20T10:00:00.000Z",
      saved: { avatarID: "shared-img", filesModelVersion: `v:x|${M5}` },
      comments: "spare",
      modified: ["comments"],
    });
    const row = migrateTo15(old);
    expect(row.id).toBe(partRecordId(key, "JHD", M10));
    expect(row).toMatchObject({ source: "onshape-only", saved: {}, comments: "spare", modified: ["comments"] });
    expect(row).not.toHaveProperty("recordId");
    expect(row).not.toHaveProperty("recordKey");
    expect(row).not.toHaveProperty("dbUpdatedAt");
  });
  it("re-keys a version-15 row saved under the undecoded configuration", () => {
    const raw = btoa("%40scp=MinorDiameter%3D0.005%20m;Pitch=0.0008%20m");
    const old = testRow({ ...key, id: recordId(key, "JHD") + configTag(raw), entityID: "JHD", configuration: raw, source: "db", saved: { avatarID: "img" } });
    const row = migrateTo15(old);
    expect(row.id).toBe(partRecordId(key, "JHD", raw));
    expect(row.id).not.toBe(old.id);
    expect(row).toMatchObject({ source: "onshape-only", saved: {} });
  });

  it("leaves unconfigured parts and sub-assemblies as they were", () => {
    const plain = testRow({ ...key, id: recordId(key, "JHD"), entityID: "JHD" });
    expect(migrateTo15(plain)).toBe(plain);
    const asm = testRow({ ...key, isAssembly: true, configuration: M5 });
    expect(migrateTo15(asm)).toBe(asm);
  });
});
