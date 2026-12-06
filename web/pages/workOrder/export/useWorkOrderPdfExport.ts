import { showErrorToast } from "../../../util/errorToast";
import { useRef, useState } from "react";
import { printPartsPdf } from "../../../util/export/exportPartsPdf";
import type WorkOrderTableRow from "../table/WorkOrderTableRow";
import { showToast } from "../../../../shared/util/misc/toast";
import { strings } from "../workOrder.strings";

interface PdfExportOptions {
  /** The row a table <tr> shows. */
  rowFromElement: (tr: Element) => WorkOrderTableRow | undefined;
  title: string;
  /** The assembly's name, when known. */
  assemblyName?: string;
  /** The active filters in words (none: "All parts"). */
  filterLines: string[];
}

/**
 * Exports the work-order parts the table shows (filtered and in its sort
 * order: image, name, catalog number, quantity) to a PDF. Put `tableAreaRef`
 * on the element around the table; `pdfProgress` is null when idle.
 */
export function useWorkOrderPdfExport({ rowFromElement, title, assemblyName, filterLines }: PdfExportOptions) {
  const tableAreaRef = useRef<HTMLDivElement>(null);
  /** null when idle; otherwise images loaded so far. */
  const [pdfProgress, setPdfProgress] = useState<{ loaded: number; total: number } | null>(null);

  const exportPdf = async () => {
    // The rows as the table shows them: filtered and in its sort order.
    const shownRows = Array.from(tableAreaRef.current?.querySelectorAll("[data-row-id]") ?? [])
      .map(rowFromElement)
      .filter((r): r is WorkOrderTableRow => !!r);
    if (shownRows.length === 0) {
      showToast(strings.t("nothingToExport"), "info");
      return;
    }

    setPdfProgress({ loaded: 0, total: 0 });
    // The PDF itself stays English (an exported file); only the page's messages follow the language.
    try {
      await printPartsPdf({
        title,
        subtitleLines: [
          assemblyName ? `Assembly: ${assemblyName}` : "",
          filterLines.length > 0 ? `Filters: ${filterLines.join(" · ")}` : "All parts",
          `Exported ${new Date().toLocaleString("en-GB", { timeZone: "Asia/Jerusalem" })}`,
        ],
        rows: shownRows.map((r) => ({
          name: r.name,
          catalogNumber: r.catalogNumber,
          quantity: r.quantityTotal,
          size: r.size,
          imageSrc: r.avatar,
        })),
        onProgress: (loaded, total) => setPdfProgress({ loaded, total }),
      });
    } catch (err: any) {
      console.error("PDF export failed:", err);
      showErrorToast(strings.t("couldntExportPdf"), err, "Exporting the PDF");
    } finally {
      setPdfProgress(null);
    }
  };

  return { tableAreaRef, pdfProgress, exportPdf };
}
