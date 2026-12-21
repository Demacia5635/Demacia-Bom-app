import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fetchFromApi } from "../../../shared/util/api/ApiService";
import type { WorkOrderModel } from "../../../shared/util/misc/models";
import { useThemeClasses } from "../../hooks/useThemeClasses";
import { localeOf } from "../../../shared/i18n/language";
import { strings } from "./bom.strings";
import { workOrderPath, workOrderTitle } from "../../util/workOrders/workOrderAddress";

/** dd/mm/yy in Israel time, in the language's locale; "" for no / a bad date. */
const formatDate = (iso: string | undefined) => {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(localeOf(), { timeZone: "Asia/Jerusalem", day: "2-digit", month: "2-digit", year: "2-digit" }).format(d);
};

/**
 * "Work orders for this assembly" under the BOM page's header (QW4): each
 * links to its work order, newest first. Uses ?bomID= on the list route; an
 * older server ignores it, so the list is also filtered here.
 */
export default function BomWorkOrders({ bomId }: { bomId: string }) {
  const t = strings.useT();
  const theme = useThemeClasses();
  const [workOrders, setWorkOrders] = useState<WorkOrderModel[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchFromApi<WorkOrderModel[]>(`/db/workOrder/all?bomID=${encodeURIComponent(bomId)}`)
      .then((list) => {
        if (cancelled) return;
        const mine = (list || []).filter((wo) => wo.bomID === bomId);
        mine.sort((a, b) => (Date.parse(b.createdAt ?? "") || 0) - (Date.parse(a.createdAt ?? "") || 0));
        setWorkOrders(mine);
      })
      .catch((err) => console.error("Couldn't load this assembly's work orders:", err));
    return () => {
      cancelled = true;
    };
  }, [bomId]);

  if (!workOrders) return null;
  return (
    <section aria-label={t("workOrdersAria")} className="print:hidden">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h2 className={`text-xs font-semibold uppercase tracking-wide ${theme.textLabel}`}>
          {t("workOrdersCount", { count: workOrders.length })}
        </h2>
        {workOrders.length === 0 && (
          <span className={theme.textMuted}>{t("workOrdersNone")}</span>
        )}
        {workOrders.map((wo) => (
          <Link
            key={wo.id}
            to={workOrderPath(wo)}
            className={`inline-flex items-baseline gap-1.5 rounded-full border px-2.5 py-0.5 hover:border-blue-500 hover:text-blue-500 ${theme.border} ${theme.textValue}`}
          >
            <span className="font-medium">{workOrderTitle(wo)}</span>
            {(wo.workOrderOwner || wo.createdAt) && (
              <span className={`text-xs ${theme.textMuted}`}>
                <bdi>{[wo.workOrderOwner, formatDate(wo.createdAt)].filter(Boolean).join(" · ")}</bdi>
              </span>
            )}
          </Link>
        ))}
      </div>
    </section>
  );
}
