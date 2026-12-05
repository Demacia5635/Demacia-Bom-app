import { useCallback, useState } from "react";
import { fetchFromApi } from "../../../../shared/util/api/ApiService";
import type { WorkOrderModel } from "../../../../shared/util/misc/models";
import type { WorkOrderDeletion } from "../../../util/workOrders/workOrderDeletion";

/**
 * The work order's deletion as the page shows it (M4): what it loaded with,
 * then what Accept / Restore / a refused save (409) changed, without loading
 * the parts again. `hidden`: waiting for deletion or deleted, so read-only.
 */
export function useWorkOrderDeletion(workOrder: WorkOrderModel | null) {
  const [changed, setChanged] = useState<{ id: string; deletion: WorkOrderDeletion | null } | null>(null);
  const deletion = changed && changed.id === workOrder?.id ? changed.deletion : (workOrder?.deletion ?? null);
  const set = useCallback((d: WorkOrderDeletion | null) => {
    if (workOrder) setChanged({ id: workOrder.id, deletion: d });
  }, [workOrder]);
  /** Reads the order again (a save was refused: someone deleted it meanwhile). */
  const refresh = useCallback(() => {
    if (!workOrder) return;
    fetchFromApi<WorkOrderModel>(`/db/workOrder/id/${encodeURIComponent(workOrder.id)}`)
      .then((wo) => set(wo?.deletion ?? null))
      .catch(() => undefined);
  }, [workOrder, set]);
  return { deletion, hidden: !!deletion, setDeletion: set, refresh };
}
