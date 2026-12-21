/**
 * #/workOrder/<number> (#50), or an old #/workOrder/<id>: finds the work
 * order and shows its page. A number is digits only (1-9 of them); anything
 * else is an id (old links; the page then moves the address to the number).
 * An unknown number says so.
 */
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { fetchFromApi } from "../../../shared/util/api/ApiService";
import type { WorkOrderModel } from "../../../shared/util/misc/models";
import ErrorBanner, { ErrorText } from "../../components/ErrorBanner";
import { SkeletonTable } from "../../components/Skeleton";
import { knownIdForSerial, rememberSerial, SERIAL_IN_ADDRESS } from "../../util/workOrders/workOrderAddress";
import WorkOrderDetailsPage from "./WorkOrderDetailsPage";
import { strings } from "./workOrder.strings";

type Found = { address: string; id?: string; notFound?: boolean; error?: unknown };

export default function WorkOrderAddress() {
  const t = strings.useT();
  const address = useParams<{ workOrderID: string }>().workOrderID ?? "";
  const serial = SERIAL_IN_ADDRESS.test(address) ? Number(address) : undefined;
  const [found, setFound] = useState<Found | null>(null);

  useEffect(() => {
    if (serial === undefined || knownIdForSerial(serial)) return;
    let cancelled = false;
    fetchFromApi<WorkOrderModel>(`/db/workOrder/serial/${serial}`)
      .then((wo) => {
        if (cancelled) return;
        rememberSerial(wo);
        setFound({ address, id: wo.id });
      })
      .catch((err: { statusCode?: number }) => {
        if (!cancelled) setFound(err?.statusCode === 404 ? { address, notFound: true } : { address, error: err });
      });
    return () => { cancelled = true; };
  }, [address, serial]);

  const id = serial === undefined ? address : knownIdForSerial(serial) ?? (found?.address === address ? found.id : undefined);
  // Keyed by the id: the move from an id address to the number keeps the page as it is.
  if (id) return <WorkOrderDetailsPage key={id} workOrderID={id} />;
  const failed = found?.address === address ? found : null;
  if (failed?.notFound) {
    return (
      <div className="p-4 sm:p-6">
        <ErrorBanner title={t("notFoundTitle")} className="p-4 rounded-lg">
          <p>{t("notFoundSerial", { n: String(serial) })}</p>
        </ErrorBanner>
      </div>
    );
  }
  if (failed?.error) {
    return (
      <div className="p-4 sm:p-6">
        <ErrorBanner title={t("errorLoading")} className="p-4 rounded-lg">
          <ErrorText error={failed.error} action="Finding the work order by its number" />
        </ErrorBanner>
      </div>
    );
  }
  return <div className="p-4 sm:p-6"><SkeletonTable label={t("loadingParts")} /></div>;
}
