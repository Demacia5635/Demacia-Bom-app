/**
 * "Export all STLs" (#58): one ZIP with every work-order line's STL that
 * exists, fetched like a single STL download (downloadDriveFile's request).
 * fflate is loaded only when a ZIP is made (a dynamic import), so it isn't in
 * the page's main bundle.
 */
import { fetchDriveFileBlob, saveBlob } from "../../../../shared/util/api/ApiService";

/** A work-order line's STL name: "<name>.stl", with " x<quantity>" when it needs more than one ("2714-2006 x8.stl"). */
export function workOrderStlName(name: string | undefined, quantity: number | undefined): string {
  const base = (name ?? "").trim() || "part";
  const count = Math.floor(Number(quantity) || 0);
  return count > 1 ? `${base} x${count}.stl` : `${base}.stl`;
}

/**
 * A name that is safe as one entry in a ZIP: no folders ("/" or "\\"),
 * no characters Windows refuses, no leading dots, never empty.
 */
export function zipEntryName(name: string): string {
  const cleaned = [...name]
    .filter((c) => c.charCodeAt(0) > 0x1f && c.charCodeAt(0) !== 0x7f)
    .join("")
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/^[.\s]+/, "")
    .trim();
  return cleaned || "part.stl";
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

export interface StlLine {
  name?: string;
  quantityTotal?: number;
  /** The STL's Drive file id; empty when the line has none. */
  exportSTL?: string;
}

export interface StlZipResult {
  /** STLs in the ZIP. */
  saved: number;
  /** Lines with no STL. */
  skipped: number;
  /** STLs that couldn't be downloaded. */
  failed: number;
}

/** How many STLs are fetched at once. */
const PARALLEL = 3;

/**
 * Fetches every line's STL and saves them as one ZIP named `zipName`.
 * Lines with no STL are skipped; an STL that fails to download is counted
 * and left out. Saves nothing when no STL could be fetched.
 */
export async function exportStlZip(
  lines: StlLine[],
  zipName: string,
  onProgress?: (done: number, total: number) => void,
): Promise<StlZipResult> {
  const withStl = lines.filter((line) => !!line.exportSTL);
  const names = uniqueNames(withStl.map((line) => zipEntryName(workOrderStlName(line.name, line.quantityTotal))));
  const files: Record<string, Uint8Array> = {};
  let done = 0;
  let failed = 0;
  let next = 0;
  onProgress?.(0, withStl.length);

  const worker = async () => {
    while (next < withStl.length) {
      const i = next++;
      try {
        const blob = await fetchDriveFileBlob(withStl[i].exportSTL!);
        files[names[i]] = new Uint8Array(await blob.arrayBuffer());
      } catch (err) {
        console.error("Failed to download an STL for the ZIP:", err);
        failed++;
      }
      onProgress?.(++done, withStl.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL, withStl.length) }, worker));

  const saved = Object.keys(files).length;
  if (saved > 0) {
    // In the ZIP in the lines' order, not the order they arrived in.
    const ordered: Record<string, Uint8Array> = {};
    for (const name of names) if (files[name]) ordered[name] = files[name];
    const { zipSync } = await import("fflate");
    const zipped = zipSync(ordered, { level: 6 });
    saveBlob(new Blob([zipped as Uint8Array<ArrayBuffer>], { type: "application/zip" }), zipName);
  }
  return { saved, skipped: lines.length - withStl.length, failed };
}
