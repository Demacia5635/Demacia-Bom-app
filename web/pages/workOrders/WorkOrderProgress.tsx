import { useThemeClasses } from "../../hooks/useThemeClasses";
import { summaryLine, type WorkOrderSummary } from "./workOrderSummary";
import { progressOfSummary } from "../../util/workOrders/workOrderProgress";
import { strings } from "./workOrders.strings";

/**
 * A work order's progress in the list (QW14): a bar of finished parts (made
 * and bought, untracked left out) and a summary line (made parts by status,
 * then bought parts: summaryLine),
 * from the server's work-order summary.
 */
export default function WorkOrderProgress({ summary }: { summary: WorkOrderSummary }) {
  const t = strings.useT();
  const theme = useThemeClasses();
  if (summary.error) {
    return <p className="text-xs text-amber-600" title={summary.error}>{t("progressUnavailable", { error: summary.error })}</p>;
  }
  const { finished, total, percent } = progressOfSummary(summary);
  const line = summaryLine(summary);
  const qty = summary.madeQty != null ? t("piecesFinished", { finished: summary.finishedQty ?? 0, total: summary.madeQty }) : undefined;

  return (
    <div className="mt-1.5 space-y-1">
      {total > 0 ? (
        <div className="flex items-center gap-2" title={qty}>
          <div
            role="progressbar"
            aria-label={t("finishedParts")}
            aria-valuemin={0}
            aria-valuemax={total}
            aria-valuenow={finished}
            className={`h-1.5 w-40 max-w-full rounded-full overflow-hidden ${theme.imageBox}`}
          >
            <div className={`h-full rounded-full ${percent === 100 ? "bg-emerald-500" : "bg-blue-500"}`} style={{ width: `${percent}%` }} />
          </div>
          <span className={`text-xs tabular-nums ${theme.textMuted}`}>
            {t("finishedOfTotal", { finished, total, percent })}
          </span>
        </div>
      ) : (
        <p className={`text-xs ${theme.textMuted}`}>{t("nothingToFollow")}</p>
      )}
      {line && <p className={`text-xs ${theme.textMuted}`}>{line}</p>}
    </div>
  );
}
