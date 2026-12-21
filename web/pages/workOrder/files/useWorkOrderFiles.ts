import { useCallback, useEffect, useState } from "react";
import type { ColumnConfig } from "../../../../shared/table/Table";
import { isBoughtType } from "../../../../shared/util/parts/partType";
import { fileCounts, loadWorkOrderFiles, type WorkOrderFiles } from "../../../util/workOrders/productionFiles";
import type WorkOrderTableRow from "../table/WorkOrderTableRow";
import { strings } from "./files.strings";

/**
 * The work order's files and its parts' drawings (#40), loaded with the page
 * and again after each change. null until loaded. A work order the server
 * can't list files for (an older server, a deleted order) shows none.
 */
export function useWorkOrderFiles(workOrderID: string) {
  const [files, setFiles] = useState<WorkOrderFiles | null>(null);
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let cancelled = false;
    loadWorkOrderFiles(workOrderID)
      .then((found) => { if (!cancelled) setFiles({ files: found?.files ?? [], drawings: found?.drawings ?? [] }); })
      .catch((err) => {
        console.warn("Work-order files not loaded", err);
        if (!cancelled) setFiles((before) => before ?? { files: [], drawings: [] });
      });
    return () => { cancelled = true; };
  }, [workOrderID, tick]);
  const reload = useCallback(() => setTick((n) => n + 1), []);
  return { files, reload };
}

/** Bought items have no files (the server refuses them too). */
export const hasFiles = (row: WorkOrderTableRow) => !!row.partID && !isBoughtType(row);

/** The Files column: "Files (3)", "⚠ Files (1)" when some wait for a decision; opens the line's files. */
export function filesColumn(files: WorkOrderFiles | null, onOpen: (row: WorkOrderTableRow) => void, t = strings.t): ColumnConfig<WorkOrderTableRow> {
  return {
    key: "files",
    label: t("colFiles"),
    type: "button",
    buttonText: t("filesButton"),
    rowButtonText: (row) => {
      if (!hasFiles(row)) return "—";
      const { open, pending } = fileCounts(files, row.partID);
      if (pending > 0) return t("filesButtonPending", { n: String(open) });
      return open > 0 ? t("filesButtonCount", { n: String(open) }) : t("filesButton");
    },
    rowButtonClass: (row) => (hasFiles(row) && fileCounts(files, row.partID).pending > 0 ? "cell-btn-warn" : undefined),
    buttonTitle: t("filesButtonTitle"),
    isDisabled: (row) => !hasFiles(row),
    onButtonClick: (row) => { if (hasFiles(row)) onOpen(row); },
  };
}
