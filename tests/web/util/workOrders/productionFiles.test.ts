import { describe, expect, it } from "vitest";
import {
  canProcess,
  downloadable,
  downloadName,
  fileCounts,
  filesOfPart,
  isOpen,
  isShownPicture,
  kindOfDropped,
  lineTitle,
  pairFiles,
  type ProductionFile,
  type WorkOrderFiles,
} from "../../../../web/util/workOrders/productionFiles";
import { stateText } from "../../../../web/pages/workOrder/files/fileState";
import { strings } from "../../../../web/pages/workOrder/files/files.strings";
import { filesText } from "../../../../web/pages/workOrder/export/useWorkOrderPdfExport";

const t = (key: keyof typeof strings.en, vars?: Record<string, string>) =>
  strings.en[key].replace(/\{(\w+)\}/g, (_, k: string) => vars?.[k] ?? "");

const f = (over: Partial<ProductionFile>): ProductionFile => ({
  id: "11111111-2222-3333-4444-555555555555",
  kind: "gcode",
  partID: "p1",
  label: "plate.gcode",
  name: "9901-1101 v3 Up to date.gcode",
  mimeType: "text/plain",
  size: 1200,
  catalogNumber: "9901-1101",
  state: "current",
  uploadedBy: "Dana",
  createdAt: "2026-12-20T10:00:00Z",
  ...over,
});

const all: WorkOrderFiles = {
  files: [
    f({ id: "a", state: "current" }),
    f({ id: "b", state: "pending", pendingReason: "geometry" }),
    f({ id: "c", state: "old", kind: "picture", mimeType: "image/png" }),
    f({ id: "d", state: "obsolete", trashedAt: "2026-12-21T10:00:00Z" }),
    f({ id: "e", partID: "p2" }),
  ],
  drawings: [f({ id: "g", kind: "drawing", mimeType: "application/pdf", state: "pending", pendingReason: "newDrawing" })],
};

describe("work-order files (#40)", () => {
  it("groups a line's files and its part's drawings, leaving obsolete ones out", () => {
    const mine = filesOfPart(all, "p1");
    // "d" is obsolete (trashed): obsolete means gone from the site.
    expect(mine.gcode.map((x) => x.id)).toEqual(["a", "b"]);
    expect(mine.picture.map((x) => x.id)).toEqual(["c"]);
    expect(mine.drawing.map((x) => x.id)).toEqual(["g"]);
    expect(filesOfPart(null, "p1").gcode).toEqual([]);
    expect(filesOfPart(all, undefined).drawing).toEqual([]);
    const withObsolete: WorkOrderFiles = { files: [f({ id: "o", state: "obsolete" }), f({ id: "t", state: "old", trashedAt: "2026-12-21T10:00:00Z" })], drawings: [] };
    expect(filesOfPart(withObsolete, "p1").gcode).toEqual([]);
    expect(fileCounts(withObsolete, "p1")).toEqual({ open: 0, pending: 0 });
  });

  it("counts open files and those waiting for a decision", () => {
    expect(fileCounts(all, "p1")).toEqual({ open: 3, pending: 2 });
    expect(fileCounts(all, "p2")).toEqual({ open: 1, pending: 0 });
  });

  it("never offers a download for obsolete or removed files", () => {
    expect(downloadable(f({ state: "current" }))).toBe(true);
    expect(downloadable(f({ state: "old" }))).toBe(true);
    expect(downloadable(f({ state: "obsolete" }))).toBe(false);
    expect(downloadable(f({ state: "old", trashedAt: "2026-12-21T10:00:00Z" }))).toBe(false);
    expect(isOpen(f({ state: "old" }))).toBe(false);
  });

  it("shows a picture only when the server's type and the record's agree on PNG, JPEG or WebP", () => {
    const png = f({ kind: "picture", mimeType: "image/png" });
    expect(isShownPicture(new Blob([], { type: "image/png" }), png)).toBe(true);
    expect(isShownPicture(new Blob([], { type: "image/jpeg" }), png)).toBe(false);
    expect(isShownPicture(new Blob([], { type: "image/svg+xml" }), f({ mimeType: "image/svg+xml" }))).toBe(false);
    expect(isShownPicture(new Blob([], { type: "application/pdf" }), f({ mimeType: "application/pdf" }))).toBe(false);
    expect(isShownPicture(new Blob([], { type: "text/html" }), f({ mimeType: "text/html" }))).toBe(false);
  });

  it("saves under the server's name, never the uploader's label", () => {
    expect(downloadName(f({ label: "../../evil.exe", name: "9901-1101 v3 Up to date.gcode" }))).toBe("9901-1101 v3 Up to date.gcode");
    expect(downloadName(f({ label: "x.gcode", name: "" }))).toBe("gcode-11111111");
  });

  it("says pending as a warning, never as Up to date, and who decided", () => {
    expect(stateText(f({ state: "pending" }), t)).toEqual({ text: "⚠ Needs a decision", tone: "warn" });
    expect(stateText(f({ state: "current" }), t).text).toBe("Up to date");
    expect(stateText(f({ state: "obsolete", decidedBy: "Noa", decidedAt: "2026-12-21T10:00:00Z" }), t).text).toBe("Obsolete, set by Noa, 21/12/2026");
    expect(stateText(f({ state: "old", decidedBy: "Noa", decidedAt: "2026-12-21T10:00:00Z" }), t).text).toBe("Old, set by Noa, 21/12/2026");
  });

  it("lists files in the PDF by name and state only", () => {
    const text = filesText(all, "p1", t);
    // The Drive name, never the uploaded name ("plate.gcode").
    // The obsolete one isn't listed.
    expect(text).toBe("9901-1101 v3 Up to date.gcode (Up to date); 9901-1101 v3 Up to date.gcode (⚠ Needs a decision); 9901-1101 v3 Up to date.gcode (Old); 9901-1101 v3 Up to date.gcode (⚠ Needs a decision)");
    expect(text).not.toContain("Obsolete");
    expect(text).not.toContain("plate.gcode");
    expect(text).not.toMatch(/https?:|drive|\/api\//i);
  });
});

describe("kindOfDropped", () => {
  const k = (name: string, type = "") => kindOfDropped({ name, type });
  it("sends PDFs to drawings", () => {
    expect(k("fork.pdf", "application/pdf")).toBe("drawing");
    expect(k("FORK.PDF")).toBe("drawing");
  });
  it("sends PNG, JPEG and WebP to pictures", () => {
    expect(k("a.png", "image/png")).toBe("picture");
    expect(k("a.jpg", "image/jpeg")).toBe("picture");
    expect(k("a.webp", "image/webp")).toBe("picture");
    expect(k("a.JPEG")).toBe("picture");
  });
  it("sends everything else to G-code (the server checks the bytes)", () => {
    expect(k("op1.nc")).toBe("gcode");
    expect(k("op1.gcode", "text/plain")).toBe("gcode");
    expect(k("a.gif", "image/gif")).toBe("gcode");
    expect(k("a.svg", "image/svg+xml")).toBe("gcode");
    expect(k("noext")).toBe("gcode");
  });
  it("goes by the browser's type when it has one", () => {
    expect(k("a.png", "text/plain")).toBe("gcode");
  });
});

describe("lineTitle", () => {
  it("shows the number and the name", () => {
    expect(lineTitle("9901-1101", "Wheel fork")).toBe("9901-1101 Wheel fork");
  });
  it("shows the number once when the name repeats it", () => {
    expect(lineTitle("2714-1203", "2714-1203")).toBe("2714-1203");
    expect(lineTitle("2714-1203", " 2714-1203 ")).toBe("2714-1203");
  });
  it("shows whichever one exists", () => {
    expect(lineTitle(undefined, "Wheel fork")).toBe("Wheel fork");
    expect(lineTitle("9901-1101", "")).toBe("9901-1101");
  });
});

describe("pairFiles", () => {
  const g = (id: string, over: Partial<ProductionFile> = {}) => f({ id, kind: "gcode", revision: 2, ...over });
  const p = (id: string, over: Partial<ProductionFile> = {}) => f({ id, kind: "picture", mimeType: "image/png", revision: 2, ...over });
  const ids = (pairs: ReturnType<typeof pairFiles>) => pairs.map((x) => `${x.gcode?.id ?? "-"}+${x.picture?.id ?? "-"}`);

  it("pairs a G-code with the picture that replaced its old one (seq 1 with seq 2)", () => {
    const pairs = pairFiles(
      [g("g1", { seq: 1, createdAt: "2026-12-20T10:00:00Z" })],
      [p("pNew", { seq: 2, createdAt: "2026-12-21T10:00:00Z" })],
    );
    expect(ids(pairs)).toEqual(["g1+pNew"]);
  });

  it("pairs by upload order; seq only breaks ties", () => {
    const same = "2026-12-20T10:00:00Z";
    const pairs = pairFiles(
      [g("g2", { seq: 2, createdAt: same }), g("g1", { seq: 1, createdAt: same })],
      [p("p1", { seq: 1, createdAt: same }), p("p2", { seq: 2, createdAt: same })],
    );
    expect(ids(pairs).sort()).toEqual(["g1+p1", "g2+p2"]);
  });

  it("without seq, pairs the n-th upload of a revision with the n-th of the other kind", () => {
    const pairs = pairFiles(
      [g("g1", { createdAt: "2026-12-20T10:00:00Z" }), g("g2", { createdAt: "2026-12-20T11:00:00Z" })],
      [p("p1", { createdAt: "2026-12-20T10:05:00Z" }), p("p2", { createdAt: "2026-12-20T11:05:00Z" })],
    );
    expect(ids(pairs)).toEqual(["g2+p2", "g1+p1"]);
  });

  it("shows unmatched files on their own", () => {
    const pairs = pairFiles([g("g1"), g("g3", { revision: 3 })], [p("p1"), p("p4", { revision: 4 })]);
    expect(ids(pairs).sort()).toEqual(["-+p4", "g1+p1", "g3+-"]);
  });

  it("doesn't pair an old file with one in use; old ones pair among themselves; in-use pairs first", () => {
    const pairs = pairFiles(
      [g("gOld", { state: "old", seq: 1, createdAt: "2026-12-21T10:00:00Z" }), g("gNow", { state: "pending" })],
      [p("pNow", { state: "current" }), p("pOld", { state: "old", seq: 3, createdAt: "2026-12-19T10:00:00Z" })],
    );
    expect(ids(pairs)).toEqual(["gNow+pNow", "gOld+pOld"]);
  });
});

describe("canProcess", () => {
  it("allows G-code in use that wasn't processed yet", () => {
    expect(canProcess(f({}))).toBe(true);
    expect(canProcess(f({ state: "pending" }))).toBe(true);
  });

  it("refuses old, obsolete, trashed or already processed files, and other kinds", () => {
    expect(canProcess(f({ state: "old" }))).toBe(false);
    expect(canProcess(f({ state: "obsolete" }))).toBe(false);
    expect(canProcess(f({ trashedAt: "2026-12-20T10:00:00Z" }))).toBe(false);
    expect(canProcess(f({ processedFrom: "f-old" }))).toBe(false);
    expect(canProcess(f({ kind: "picture", mimeType: "image/png" }))).toBe(false);
    expect(canProcess(f({ kind: "drawing", mimeType: "application/pdf" }))).toBe(false);
  });
});
