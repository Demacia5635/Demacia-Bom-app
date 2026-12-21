import { fetchFromApi } from "../../../shared/util/api/ApiService";
import { progressOfSummary, type Progress } from "../../util/workOrders/workOrderProgress";
import { isRtl, isolate } from "../../../shared/i18n/language";
import { strings } from "./workOrders.strings";
import { optionLabel } from "../../../shared/util/workOrders/workOrders.strings";

/**
 * One work order's progress, from GET /db/workOrder/summary (server/API.md).
 * Its finished progress counts made and bought lines (`progress`, or the same
 * numbers from the older fields: workOrderProgress.ts), as the page does.
 */
export interface WorkOrderSummary {
  id: string;
  lines?: number;
  trackedParts?: number;
  madeParts?: number;
  finishedParts?: number;
  madeQty?: number;
  finishedQty?: number;
  totalQty?: number;
  byStatus?: Record<string, number>;
  purchased?: { lines: number; toBuy: number; finished: number; untracked: number };
  /** Finished of every followed line, made and bought (newer servers). */
  progress?: Progress;
  updatedAt?: string;
  /** Why the counts couldn't be made (the work-order page's message). */
  error?: string;
}

/** Every work order's summary by id, or null when the server doesn't have the route yet. */
export async function loadWorkOrderSummaries(): Promise<Map<string, WorkOrderSummary> | null> {
  try {
    const list = await fetchFromApi<WorkOrderSummary[]>("/db/workOrder/summary");
    return new Map((list || []).map((s) => [s.id, s] as const));
  } catch {
    return null; // an older server (404) or offline: the list just shows no progress
  }
}

/** Whether a work order still has parts to make or buy (unknown: false). */
export const hasUnfinishedParts = (summary: WorkOrderSummary | undefined): boolean => {
  if (!summary || summary.error) return false;
  const p = progressOfSummary(summary);
  return p.finished < p.total;
};

/** The statuses shown in the summary line, in workflow order (others after). */
const STATUS_ORDER = ["In Planning", "Manufacturing approved", "In manufacturing", "Finished Manufacturing"];

/**
 * A work order's grey summary line in the list: its made parts by status,
 * then its bought parts: "2 in production · 24 finished ·
 * 1 to buy · 19 bought". Untracked parts (made or bought) aren't listed, as
 * the progress bar leaves them out. "" when there's nothing to list.
 * Statuses as shown in the work order table (optionLabel), lower-case in English.
 */
export function summaryLine(summary: Pick<WorkOrderSummary, "byStatus" | "purchased">): string {
  const made = Object.entries(summary.byStatus ?? {})
    .filter(([status, count]) => status !== "Untracked" && count > 0)
    .sort(([a], [b]) => {
      const ia = STATUS_ORDER.indexOf(a), ib = STATUS_ORDER.indexOf(b);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
    })
    .map(([status, count]) => strings.t("statusCount", { count, status: isRtl() ? isolate(optionLabel(status)) : optionLabel(status).toLowerCase() }));
  const bought = summary.purchased;
  const boughtParts = [
    bought?.toBuy ? strings.t("toBuy", { count: bought.toBuy }) : "",
    bought?.finished ? strings.t("boughtCount", { count: bought.finished }) : "",
  ].filter(Boolean);
  return [...made, ...boughtParts].join(" · ");
}
