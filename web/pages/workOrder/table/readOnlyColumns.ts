import type { ColumnConfig } from "../../../../src/components/Table";
import type WorkOrderTableRow from "./WorkOrderTableRow";

/**
 * The work order's columns with nothing editable (a work order waiting for
 * deletion or deleted: util/workOrderDeletion.ts). Buttons (Open CAD,
 * downloads) still work.
 */
export const readOnlyColumns = (columns: ColumnConfig<WorkOrderTableRow>[]): ColumnConfig<WorkOrderTableRow>[] =>
  columns.map((c) => (c.type === "button" ? c : { ...c, isDisabled: () => true }));
