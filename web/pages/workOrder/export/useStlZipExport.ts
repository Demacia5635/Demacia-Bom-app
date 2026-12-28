/** The work-order page's "Export all STLs" button (#58): progress while the STLs download, then one message. */
import { useState } from "react";
import { showToast } from "../../../../shared/util/misc/toast";
import { strings } from "../workOrder.strings";
import { exportStlZip, type StlLine, type StlZipResult } from "./stlZip";

const { t } = strings;

/** What the user is told once the ZIP is done (or couldn't be made), and how. */
export function stlZipMessage(result: StlZipResult): { text: string; kind: "success" | "info" | "error" } {
  const notes = [
    result.skipped > 0 ? t("stlsSkipped", { n: String(result.skipped) }) : "",
    result.failed > 0 ? t("stlsFailed", { n: String(result.failed) }) : "",
  ].filter(Boolean);
  if (result.saved === 0) {
    const none = result.failed > 0 ? t("stlsAllFailed") : t("stlsNone");
    return { text: [none, ...(result.failed > 0 ? notes : [])].join(" "), kind: result.failed > 0 ? "error" : "info" };
  }
  return { text: [t("stlsSaved", { n: String(result.saved) }), ...notes].join(" "), kind: result.failed > 0 ? "info" : "success" };
}

export function useStlZipExport(lines: StlLine[], zipName: string) {
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const exportStls = async () => {
    if (progress) return;
    setProgress({ done: 0, total: 0 });
    try {
      const result = await exportStlZip(lines, zipName, (done, total) => setProgress({ done, total }));
      const message = stlZipMessage(result);
      showToast(message.text, message.kind);
    } catch (err) {
      console.error("Failed to make the STL ZIP:", err);
      showToast(t("stlsAllFailed"), "error");
    } finally {
      setProgress(null);
    }
  };

  return { stlProgress: progress, exportStls };
}
