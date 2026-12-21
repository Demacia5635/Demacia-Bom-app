import type WorkOrderTableRow from "../table/WorkOrderTableRow";
import { fileCounts, type WorkOrderFiles } from "../../../util/workOrders/productionFiles";
import { hasFiles } from "./useWorkOrderFiles";
import { strings } from "./files.strings";

/** A work-order card's Files button (phones), as the table's Files column. */
export default function CardFilesButton({ row, files, onOpen }: { row: WorkOrderTableRow; files: WorkOrderFiles | null; onOpen: (row: WorkOrderTableRow) => void }) {
  const t = strings.useT();
  if (!hasFiles(row)) return null;
  const { open, pending } = fileCounts(files, row.partID);
  const text = pending > 0 ? t("filesButtonPending", { n: String(open) }) : open > 0 ? t("filesButtonCount", { n: String(open) }) : t("filesButton");
  return (
    <button
      type="button"
      // The card opens the Part Portal on a tap: not this button's.
      onClick={(e) => { e.stopPropagation(); onOpen(row); }}
      title={pending > 0 ? t("filesButtonPendingTitle") : t("filesButtonTitle")}
      className={`mt-1 px-2.5 py-1 rounded-full border text-xs font-semibold ${pending > 0 ? "border-amber-500 text-amber-700 dark:text-amber-300 bg-amber-500/10" : "border-zinc-400 dark:border-zinc-600"}`}
    >
      {text}
    </button>
  );
}
