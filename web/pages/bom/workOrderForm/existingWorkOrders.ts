import type { WorkOrderModel } from "../../../../shared/util/misc/models";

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
  const name = newest?.name?.trim() || "Unnamed work order";
  const more = orders.length > 1 ? ` (+${orders.length - 1} more)` : "";
  return `This BOM already has a work order, “${name}”${more}.`;
}

export const EXISTING_ORDER_BODY = "It updates automatically when the BOM changes.";
