/**
 * The work-order table's "Export all STLs" / "Export all Parasolids" (#58),
 * on the Export STL / Export Parasolid column headers: progress while the
 * files download, then one message.
 */
import { useCallback, useRef, useState } from "react";
import { showToast } from "../../../../shared/util/misc/toast";
import { safeFileName } from "../../../util/export/exportCsv";
import { strings } from "../workOrder.strings";
import { exportFilesZip, ZIP_KINDS, type ZipKind, type ZipResult } from "./filesZip";

const { t } = strings;

/** What the user is told once the ZIP is done (or couldn't be made), and how. */
export function zipMessage(result: ZipResult, kind: ZipKind): { text: string; kind: "success" | "info" | "error" } {
  const label = ZIP_KINDS[kind].label;
  const notes = [
    result.skipped > 0 ? t("zipSkipped", { kind: label, n: String(result.skipped) }) : "",
    result.failed > 0 ? t("zipFailed", { kind: label, n: String(result.failed) }) : "",
  ].filter(Boolean);
  if (result.saved === 0) {
    if (result.failed > 0) return { text: [t("zipAllFailed", { kind: label }), ...notes].join(" "), kind: "error" };
    return { text: t("zipNone", { kind: label }), kind: "info" };
  }
  return { text: [t("zipSaved", { kind: label, n: String(result.saved) }), ...notes].join(" "), kind: result.failed > 0 ? "info" : "success" };
}

/** The lines' fields a ZIP reads. */
interface Row {
  name?: string;
  quantityTotal?: number;
  exportSTL?: string;
  exportParasolid?: string;
}

export interface ZipProgress {
  kind: ZipKind;
  done: number;
  total: number;
}

export function useFilesZipExport() {
  const [progress, setProgress] = useState<ZipProgress | null>(null);
  const running = useRef(false);

  /** Saves every line's file of `kind` as "<workOrderName> STLs.zip" (or "Parasolids"). One ZIP at a time. */
  const exportZip = useCallback(async (kind: ZipKind, rows: Row[], workOrderName: string) => {
    if (running.current) return;
    running.current = true;
    const { field, extension, zipSuffix } = ZIP_KINDS[kind];
    setProgress({ kind, done: 0, total: 0 });
    try {
      const lines = rows.map((row) => ({ name: row.name, quantityTotal: row.quantityTotal, fileId: row[field] }));
      const result = await exportFilesZip(lines, extension, safeFileName(`${workOrderName} ${zipSuffix}`, "zip"), (done, total) =>
        setProgress({ kind, done, total }),
      );
      const message = zipMessage(result, kind);
      showToast(message.text, message.kind);
    } catch (err) {
      console.error("Failed to make the ZIP:", err);
      showToast(t("zipAllFailed", { kind: ZIP_KINDS[kind].label }), "error");
    } finally {
      running.current = false;
      setProgress(null);
    }
  }, []);

  return { zipProgress: progress, exportZip };
}
