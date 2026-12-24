import { showErrorToast } from "../../../util/errorToast";
import { useRef, useState } from "react";
import { printWorkOrderPdf, type PdfColumn } from "../../../util/export/workOrderPdf";
import type WorkOrderTableRow from "../table/WorkOrderTableRow";
import type { WorkOrderModel } from "../../../../shared/util/misc/models";
import type { Progress } from "../../../util/workOrders/workOrderProgress";
import { showToast } from "../../../../shared/util/misc/toast";
import { optionLabel } from "../table/workOrderOptions";
import { designerOfRow } from "../table/WorkOrderColumns";
import { partTypeLabel } from "../../../util/partTypeLabel";
import { partTypeOf } from "../../../../shared/util/parts/partType";
import { workOrderTitle } from "../../../util/workOrders/workOrderAddress";
import { strings } from "../workOrder.strings";
import { downloadName, filesOfPart, type WorkOrderFiles } from "../../../util/workOrders/productionFiles";
import { stateText } from "../files/fileState";
import { strings as fileStrings } from "../files/files.strings";

interface PdfExportOptions {
  /** The row a table <tr> shows. */
  rowFromElement: (tr: Element) => WorkOrderTableRow | undefined;
  workOrder: WorkOrderModel | null;
  /** The assembly's name and catalog number, when known. */
  assembly: { name: string; catalogNumber: string } | null;
  /** The header's totals (all the work order's parts, not only those shown). */
  totals: { parts: number; quantity: number; progress: Progress };
  /** The active filters in words (none: all parts). */
  filterLines: string[];
  /** The work order's files (#40): listed by name and state only. */
  files: WorkOrderFiles | null;
}

/** The date as the team writes it (Israel time), e.g. "23/11/2026". */
const day = (value?: string | Date) => {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toLocaleDateString("en-GB", { timeZone: "Asia/Jerusalem" }) : "";
};

/**
 * The work order as one compact PDF (#57, util/export/workOrderPdf.ts): its
 * details, then the parts the table shows (filtered and in its sort order)
 * with all their work-order data and a small picture; no links, STL or
 * Parasolid. In the language the site is in. Put `tableAreaRef` on the
 * element around the table; `pdfProgress` is null when idle.
 */
/**
 * A line's files as text for the PDF: "Drive name (state)" each (never the uploaded name), G-code, pictures,
 * then drawings; obsolete ones are left out (filesOfPart). Never their content or a link (#57, #40).
 */
export function filesText(files: WorkOrderFiles | null, partID: string | undefined, t: typeof fileStrings.t = fileStrings.t): string {
  const { gcode, picture, drawing } = filesOfPart(files, partID);
  return [...gcode, ...picture, ...drawing]
    .map((f) => `${downloadName(f)} (${stateText(f, t).text})`)
    .join("; ");
}

export function useWorkOrderPdfExport({ rowFromElement, workOrder, assembly, totals, filterLines, files }: PdfExportOptions) {
  const t = strings.useT();
  const tableAreaRef = useRef<HTMLDivElement>(null);
  /** null when idle; otherwise pictures loaded so far. */
  const [pdfProgress, setPdfProgress] = useState<{ loaded: number; total: number } | null>(null);

  const exportPdf = async () => {
    // The rows as the table shows them: filtered and in its sort order.
    const shownRows = Array.from(tableAreaRef.current?.querySelectorAll("[data-row-id]") ?? [])
      .map(rowFromElement)
      .filter((r): r is WorkOrderTableRow => !!r);
    if (shownRows.length === 0) {
      showToast(t("nothingToExport"), "info");
      return;
    }

    const columns: PdfColumn[] = [
      { label: t("colCatalogNumber"), kind: "code" },
      { label: t("colName"), kind: "name" },
      { label: t("colDesigner"), kind: "text" },
      { label: t("colRevision"), kind: "num" },
      { label: t("pdfPartType"), kind: "num" },
      { label: t("pdfQty"), kind: "qty" },
      { label: t("colMethod"), kind: "num" },
      { label: t("colStatus"), kind: "num" },
      { label: t("colPriority"), kind: "num" },
      { label: t("colOwner"), kind: "text" },
      { label: t("colArrival"), kind: "num" },
      { label: t("colMaterial"), kind: "text" },
      { label: t("colSize"), kind: "num" },
      { label: t("colComments"), kind: "text" },
      { label: fileStrings.t("colFiles"), kind: "text" },
    ];
    const label = (value?: string) => (value ? optionLabel(value) : "");
    const { progress } = totals;
    setPdfProgress({ loaded: 0, total: 0 });
    try {
      await printWorkOrderPdf({
        title: workOrderTitle(workOrder),
        facts: [
          { label: t("pdfAssembly"), value: assembly?.name ?? "" },
          { label: t("factCatalogNumber"), value: assembly?.catalogNumber ?? "" },
          { label: t("factOwner"), value: workOrder?.workOrderOwner ?? "" },
          { label: t("pdfCreated"), value: day(workOrder?.createdAt) },
          { label: t("factParts"), value: `${totals.parts} · ${totals.quantity} ${t("totalPieces")}` },
          { label: t("pdfFinished"), value: `${progress.finished}/${progress.total}${progress.total > 0 ? ` (${progress.percent}%)` : ""}` },
          { label: t("pdfShown"), value: filterLines.length > 0 ? `${shownRows.length} · ${filterLines.join(" · ")}` : t("pdfAllParts") },
          { label: t("pdfExported"), value: day(new Date()) },
        ],
        comments: workOrder?.comments,
        columns,
        rows: shownRows.map((r) => ({
          imageSrc: r.avatar,
          cells: [
            r.catalogNumber,
            r.name,
            designerOfRow(r),
            r.revision ?? "",
            partTypeLabel(r.partType ?? partTypeOf(r)),
            String(r.quantityTotal ?? ""),
            label(r.manufacturingMethod),
            label(r.statusCode),
            label(r.Priority),
            r.productionMakingOwner,
            r.approxArrivalDate,
            r.material,
            r.size ?? "",
            r.comments,
            filesText(files, r.partID),
          ],
        })),
        onProgress: (loaded, total) => setPdfProgress({ loaded, total }),
      });
    } catch (err: any) {
      console.error("PDF export failed:", err);
      showErrorToast(t("couldntExportPdf"), err, "Exporting the PDF");
    } finally {
      setPdfProgress(null);
    }
  };

  return { tableAreaRef, pdfProgress, exportPdf };
}
