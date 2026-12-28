import { beforeEach, describe, expect, it, vi } from "vitest";
import { unzipSync } from "fflate";

const saved: { blob: Blob; name: string }[] = [];
const files: Record<string, string | Error> = {};

vi.mock("../../../../../shared/util/api/ApiService", async (orig) => ({
  ...(await orig<typeof import("../../../../../shared/util/api/ApiService")>()),
  fetchDriveFileBlob: vi.fn(async (id: string) => {
    const content = files[id];
    if (content instanceof Error || content === undefined) throw content ?? new Error("missing");
    return new Blob([content]);
  }),
  saveBlob: vi.fn((blob: Blob, name: string) => saved.push({ blob, name })),
}));

const { exportStlZip, uniqueNames, workOrderStlName, zipEntryName } = await import("../../../../../web/pages/workOrder/export/stlZip");
const { stlZipMessage } = await import("../../../../../web/pages/workOrder/export/useStlZipExport");

describe("workOrderStlName", () => {
  it("adds the quantity when it is more than one", () => {
    expect(workOrderStlName("2714-2006", 8)).toBe("2714-2006 x8.stl");
  });

  it("leaves a single part's name as it is", () => {
    expect(workOrderStlName("2714-2006", 1)).toBe("2714-2006.stl");
    expect(workOrderStlName("2714-2006", 0)).toBe("2714-2006.stl");
    expect(workOrderStlName("2714-2006", undefined)).toBe("2714-2006.stl");
  });

  it("names a line with no name \"part\"", () => {
    expect(workOrderStlName("  ", 3)).toBe("part x3.stl");
  });
});

describe("zipEntryName", () => {
  it("never makes folders or hidden files", () => {
    expect(zipEntryName("../a/b\\c.stl")).toBe("-a-b-c.stl");
    expect(zipEntryName("..stl")).toBe("stl");
    expect(zipEntryName('a:b*?"<>|.stl')).toBe("a-b-.stl");
  });

  it("is never empty", () => {
    expect(zipEntryName("...")).toBe("part.stl");
  });

  it("keeps Hebrew names", () => {
    expect(zipEntryName("תושבת x2.stl")).toBe("תושבת x2.stl");
  });
});

describe("uniqueNames", () => {
  it("numbers repeated names before the extension", () => {
    expect(uniqueNames(["a.stl", "A.stl", "a.stl", "b.stl"])).toEqual(["a.stl", "A (2).stl", "a (3).stl", "b.stl"]);
  });
});

describe("exportStlZip", () => {
  beforeEach(() => {
    saved.length = 0;
    for (const key of Object.keys(files)) delete files[key];
  });

  it("saves one ZIP with every line's STL, in the lines' order, and counts lines with none", async () => {
    files.f1 = "one";
    files.f2 = "two";
    const progress: string[] = [];
    const result = await exportStlZip(
      [
        { name: "2714-2006", quantityTotal: 8, exportSTL: "f1" },
        { name: "2714-3000", quantityTotal: 1, exportSTL: "" },
        { name: "2714-2001", quantityTotal: 1, exportSTL: "f2" },
      ],
      "Work order 1042 STLs.zip",
      (done, total) => progress.push(`${done}/${total}`),
    );
    expect(result).toEqual({ saved: 2, skipped: 1, failed: 0 });
    expect(progress[0]).toBe("0/2");
    expect(progress.at(-1)).toBe("2/2");
    expect(saved).toHaveLength(1);
    expect(saved[0].name).toBe("Work order 1042 STLs.zip");
    expect(saved[0].blob.type).toBe("application/zip");
    const entries = unzipSync(new Uint8Array(await saved[0].blob.arrayBuffer()));
    expect(Object.keys(entries)).toEqual(["2714-2006 x8.stl", "2714-2001.stl"]);
    expect(new TextDecoder().decode(entries["2714-2006 x8.stl"])).toBe("one");
  });

  it("leaves out an STL that fails and counts it", async () => {
    files.f1 = "one";
    files.f2 = new Error("404");
    const result = await exportStlZip(
      [
        { name: "a", exportSTL: "f1" },
        { name: "b", exportSTL: "f2" },
      ],
      "x.zip",
    );
    expect(result).toEqual({ saved: 1, skipped: 0, failed: 1 });
    expect(Object.keys(unzipSync(new Uint8Array(await saved[0].blob.arrayBuffer())))).toEqual(["a.stl"]);
  });

  it("saves nothing when no STL could be fetched", async () => {
    const result = await exportStlZip([{ name: "a", exportSTL: "" }], "x.zip");
    expect(result).toEqual({ saved: 0, skipped: 1, failed: 0 });
    expect(saved).toHaveLength(0);
  });
});

describe("stlZipMessage", () => {
  it("says how many were saved and skipped", () => {
    expect(stlZipMessage({ saved: 3, skipped: 2, failed: 0 })).toEqual({
      text: "Saved 3 STL files in one ZIP. Lines with no STL (skipped): 2.",
      kind: "success",
    });
  });

  it("mentions failures, and is an error when nothing was saved", () => {
    expect(stlZipMessage({ saved: 1, skipped: 0, failed: 1 }).kind).toBe("info");
    expect(stlZipMessage({ saved: 0, skipped: 0, failed: 2 })).toEqual({
      text: "None of the STLs could be downloaded. STLs that failed to download (left out): 2.",
      kind: "error",
    });
    expect(stlZipMessage({ saved: 0, skipped: 4, failed: 0 })).toEqual({ text: "No line in this work order has an STL.", kind: "info" });
  });
});
