import type { WorkOrderModel } from "../../../../shared/util/misc/models";
import { isRtl, isolate } from "../../../../shared/i18n/language";
import { strings } from "../bom.strings";
import { workOrderTitle } from "../../../util/workOrders/workOrderAddress";

/** The BOM's live work orders, newest first (the list route already leaves out hidden ones). */
export function liveOrdersOf(list: WorkOrderModel[] | null | undefined, bomId: string): WorkOrderModel[] {
  const mine = (list || []).filter((wo) => wo.bomID === bomId && !wo.deletion);
  return mine.sort((a, b) => (Date.parse(b.createdAt ?? "") || 0) - (Date.parse(a.createdAt ?? "") || 0));
}

/**
 * The question before another work order for the same BOM: the newest one
 * named, "(+N more)" for the rest.
 */
export function existingOrderQuestion(orders: WorkOrderModel[]): string {
  const newest = orders[0];
  const name = workOrderTitle(newest);
  // Kept whole inside a Hebrew sentence (an old name in English).
  const shown = isRtl() ? isolate(name) : name;
  return orders.length > 1
    ? strings.t("existingMore", { name: shown, more: orders.length - 1 })
    : strings.t("existingOne", { name: shown });
}

/** The text under that question. */
export const existingOrderBody = (): string => strings.t("existingBody");
