/**
 * "Export all STLs" / "Export all Parasolids" (#58): one ZIP with every
 * work-order line's file of that kind that exists, fetched like a single
 * download (downloadDriveFile's request). fflate is loaded only when a ZIP is
 * made (a dynamic import), so it isn't in the page's main bundle.
 */
import { fetchDriveFileBlob, saveBlob } from "../../../../shared/util/api/ApiService";

/** The files a work order exports as a ZIP: the row field holding the Drive id, and the extension (as single downloads use). */
export const ZIP_KINDS = {
  stl: { field: "exportSTL", extension: "stl", label: "STL", zipSuffix: "STLs" },
  parasolid: { field: "exportParasolid", extension: "x_t", label: "Parasolid", zipSuffix: "Parasolids" },
} as const;
export type ZipKind = keyof typeof ZIP_KINDS;

/** The ZIP kind a column exports, by its key (Export STL / Export Parasolid); null for other columns. */
export function zipKindOfColumn(key: string): ZipKind | null {
  if (key === ZIP_KINDS.stl.field) return "stl";
  if (key === ZIP_KINDS.parasolid.field) return "parasolid";
  return null;
}

/** A work-order line's file name: "<name>.<ext>", with " x<quantity>" when it needs more than one ("2714-2006 x8.stl"). */
export function workOrderFileName(name: string | undefined, quantity: number | undefined, extension: string): string {
  const base = (name ?? "").trim() || "part";
  const count = Math.floor(Number(quantity) || 0);
  return count > 1 ? `${base} x${count}.${extension}` : `${base}.${extension}`;
}

/**
 * A name that is safe as one entry in a ZIP: no folders ("/" or "\\"),
 * no characters Windows refuses, no control characters, no leading dots,
 * never empty (`fallback`).
 */
export function zipEntryName(name: string, fallback = "part"): string {
  const cleaned = [...name]
    .filter((c) => c.charCodeAt(0) > 0x1f && c.charCodeAt(0) !== 0x7f)
    .join("")
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/^[.\s]+/, "")
    .trim();
  return cleaned || fallback;
}

/** Gives repeated names " (2)", " (3)"… before the extension, so no file in the ZIP overwrites another. */
export function uniqueNames(names: string[]): string[] {
  const used = new Set<string>();
  return names.map((name) => {
    const dot = name.lastIndexOf(".");
    const stem = dot > 0 ? name.slice(0, dot) : name;
    const ext = dot > 0 ? name.slice(dot) : "";
    let candidate = name;
    for (let n = 2; used.has(candidate.toLowerCase()); n++) candidate = `${stem} (${n})${ext}`;
    used.add(candidate.toLowerCase());
    return candidate;
  });
}

export interface ZipLine {
  name?: string;
  quantityTotal?: number;
  /** The file's Drive id; empty when the line has none. */
  fileId?: string;
}

export interface ZipResult {
  /** Files in the ZIP. */
  saved: number;
  /** Lines with no file. */
  skipped: number;
  /** Files that couldn't be downloaded. */
  failed: number;
}

/** How many files are fetched at once. */
const PARALLEL = 3;

/**
 * Fetches every line's file and saves them as one ZIP named `zipName`, each
 * as "<name>[ x<quantity>].<extension>". Lines with no file are skipped; a
 * file that fails to download is counted and left out. Saves nothing when no
 * file could be fetched.
 */
export async function exportFilesZip(
  lines: ZipLine[],
  extension: string,
  zipName: string,
  onProgress?: (done: number, total: number) => void,
): Promise<ZipResult> {
  const withFile = lines.filter((line) => !!line.fileId);
  const names = uniqueNames(
    withFile.map((line) => zipEntryName(workOrderFileName(line.name, line.quantityTotal, extension), `part.${extension}`)),
  );
  const files: Record<string, Uint8Array> = {};
  let done = 0;
  let failed = 0;
  let next = 0;
  onProgress?.(0, withFile.length);

  const worker = async () => {
    while (next < withFile.length) {
      const i = next++;
      try {
        const blob = await fetchDriveFileBlob(withFile[i].fileId!);
        files[names[i]] = new Uint8Array(await blob.arrayBuffer());
      } catch (err) {
        console.error("Failed to download a file for the ZIP:", err);
        failed++;
      }
      onProgress?.(++done, withFile.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL, withFile.length) }, worker));

  const saved = Object.keys(files).length;
  if (saved > 0) {
    // In the lines' order, not the order they arrived in.
    const ordered: Record<string, Uint8Array> = {};
    for (const name of names) if (files[name]) ordered[name] = files[name];
    const { zipSync } = await import("fflate");
    const zipped = zipSync(ordered, { level: 6 });
    saveBlob(new Blob([zipped as Uint8Array<ArrayBuffer>], { type: "application/zip" }), zipName);
  }
  return { saved, skipped: lines.length - withFile.length, failed };
}
