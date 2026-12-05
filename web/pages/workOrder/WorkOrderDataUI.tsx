import { useState, useEffect, type ReactNode } from "react";
import type { WorkOrderModel, BomModel } from "../../../shared/util/misc/models";
import { fetchFromApi } from "../../../shared/util/api/ApiService";
import { recordImageSrc } from "../../../shared/util/parts/recordImage";
import RecordHeaderCard from "../../components/RecordHeaderCard";
import { CatalogNumber } from "../../components/CopyButton";
import HeaderTotals from "../../components/HeaderTotals";
import { Link } from "react-router-dom";
import type { Progress } from "../../util/workOrders/workOrderProgress";

interface WorkOrderDataUIProps {
    workOrder: WorkOrderModel;
    /** The rows' totals (once loaded): lines, pieces, and the finished progress (workOrderProgress.ts). */
    totals?: { parts: number; quantity: number; progress: Progress };
    /** Next to "Open BOM": the red Delete (none on a hidden order). */
    deleteButton?: ReactNode;
}

/** The work-order page's header: the work order, with its assembly's image and catalog number. */
const WorkOrderDataUI: React.FC<WorkOrderDataUIProps> = ({ workOrder, totals, deleteButton }) => {
    // Kept with the id it was loaded for: another work order's BOM is never shown.
    const [loadedBom, setLoadedBom] = useState<{ bomID: string; bom: BomModel } | null>(null);
    const bomData = workOrder?.bomID && loadedBom?.bomID === workOrder.bomID ? loadedBom.bom : null;

    // Fetch the parent BOM data using workOrder.bomID to get its exact image source.
    // Another work order: a late reply for the previous one is ignored.
    useEffect(() => {
        const bomID = workOrder?.bomID;
        if (!bomID) return;
        let cancelled = false;
        fetchFromApi<BomModel>(`/db/bom/id/${encodeURIComponent(bomID)}`)
            .then((bom) => { if (!cancelled) setLoadedBom({ bomID, bom }); })
            .catch(() => {});
        return () => { cancelled = true; };
    }, [workOrder?.bomID]);

    return (
        <RecordHeaderCard
            compact
            className="mb-3"
            // The parent BOM's image; the work order's own until the BOM has loaded.
            imageSrc={recordImageSrc(bomData) || recordImageSrc(workOrder)}
            imageAlt={workOrder.name || "Work Order Thumbnail"}
            title={workOrder.name || "Unnamed Assembly"}
            description={workOrder.description}
            facts={[
                // Not stored on the work order: the assembly's.
                { label: "Catalog No", value: <CatalogNumber value={bomData?.catalogNumber} onHover={false} /> },
                { label: "Owner", value: workOrder.workOrderOwner || "N/A" },
                { label: "Parts", value: workOrder.parts?.length || 0 },
            ]}
            middle={totals && (
                <HeaderTotals
                    inline
                    items={[
                        { value: totals.parts, label: totals.parts === 1 ? "part" : "parts" },
                        { value: totals.quantity, label: "pieces" },
                        {
                            value: `${totals.progress.finished}/${totals.progress.total}${totals.progress.total > 0 ? ` (${totals.progress.percent}%)` : ""}`,
                            label: "finished",
                            title: "Finished parts, made and bought (bought ones when their status is Finished); untracked parts left out",
                        },
                    ]}
                />
            )}
            actions={(workOrder.bomID || deleteButton) && (
                <div className="flex items-center gap-2">
                    {workOrder.bomID && (
                        // Back to the assembly this work order was made from (QW4).
                        <Link
                            to={`/bom/${encodeURIComponent(workOrder.bomID)}`}
                            className="inline-flex h-8 items-center justify-center px-3 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-semibold tracking-wide transition-all shadow-sm whitespace-nowrap"
                        >
                            Open BOM
                        </Link>
                    )}
                    {deleteButton}
                </div>
            )}
            comments={workOrder.comments}
        />
    );
};

export default WorkOrderDataUI;
