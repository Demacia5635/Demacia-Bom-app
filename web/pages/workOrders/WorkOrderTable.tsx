import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AuthenticatedImage } from "../../../shared/components/AuthenticatedImage";
import type { WorkOrderRow } from "../../../shared/util/misc/models";
import { recordImageSrc } from "../../../shared/util/parts/recordImage";
import ImageLightbox from "../../../shared/components/ImageLightbox";
import { useThemeClasses } from "../../hooks/useThemeClasses";
import { CatalogNumber } from "../../components/CopyButton";
import WorkOrderProgress from "./WorkOrderProgress";
import type { WorkOrderSummary } from "./workOrderSummary";
import { strings } from "./workOrders.strings";
import { workOrderPath, workOrderTitle } from "../../util/workOrders/workOrderAddress";

/** `summaries`: each work order's progress by id (QW14); left out when the server has none. */
const WorkOrderTable: React.FC<{ workOrders: WorkOrderRow[]; summaries?: Map<string, WorkOrderSummary> | null }> = ({ workOrders, summaries }) => {
    const t = strings.useT();
    const navigate = useNavigate();
    const theme = useThemeClasses();
    const [enlargedImageSrc, setEnlargedImageSrc] = useState<string | null>(null);


    return (
        <div className={`${theme.cardWithText} border rounded-xl overflow-x-auto shadow-md`}>
            <table className="w-full text-start border-collapse">
                <thead>
                    <tr className={`${theme.tableHeader} border-b ${theme.border} text-xs font-semibold uppercase tracking-wider`}>
                        <th className="py-3.5 px-2 sm:px-4 w-16 sm:w-24">{t("colImage")}</th>
                        <th className="py-3.5 px-2 sm:px-4">{t("colName")}</th>
                        <th className="py-3.5 px-4 hidden md:table-cell">{t("colCatalog")}</th>
                        <th className="py-3.5 px-4 hidden md:table-cell">{t("colBomName")}</th>
                        <th className="py-3.5 px-4 hidden md:table-cell">{t("colOwner")}</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                    {workOrders.map((wo) => {
                        // The page puts the assembly's image on the row when it has one.
                        const imageSrc = recordImageSrc(wo);

                        return (
                            <tr
                                key={wo.id}
                                onClick={() => navigate(workOrderPath(wo))}
                                className={`${theme.rowHover} cursor-pointer transition-colors`}
                            >
                                <td 
                                    className="py-3 px-2 sm:px-4"
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        setEnlargedImageSrc(imageSrc || "FAILED");
                                    }}
                                >
                                    <div 
                                        className="w-12 h-12 rounded-lg overflow-hidden border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-950 flex items-center justify-center shrink-0 hover:opacity-80 transition-opacity"
                                        title={t("clickToEnlarge")}
                                    >
                                        {imageSrc ? (
                                            <AuthenticatedImage
                                                src={imageSrc}
                                                alt={workOrderTitle(wo)}
                                                className="w-full h-full object-cover"
                                            />
                                        ) : (
                                            <span className={`${theme.textMuted} text-[10px] font-mono`}>{t("noImg")}</span>
                                        )}
                                    </div>
                                </td>
                                <td className="py-3 px-2 sm:px-4 text-sm">
                                    <span className="font-medium break-words">{workOrderTitle(wo)}</span>
                                    <span className={`md:hidden flex flex-wrap items-center gap-x-2 text-xs ${theme.textMuted}`}>
                                        {wo.catalogNumber && <CatalogNumber value={wo.catalogNumber} />}
                                        {wo.bomName && <bdi>{wo.bomName}</bdi>}
                                        {wo.workOrderOwner && <span>{wo.bomName ? "· " : ""}<bdi>{wo.workOrderOwner}</bdi></span>}
                                    </span>
                                    {summaries?.get(wo.id) && <WorkOrderProgress summary={summaries.get(wo.id)!} />}
                                </td>
                                <td className={`py-3 px-4 text-sm hidden md:table-cell ${theme.textMuted}`}>
                                    <CatalogNumber value={wo.catalogNumber} />
                                </td>
                                <td className={`py-3 px-4 text-sm hidden md:table-cell ${theme.textMuted}`}>
                                    {wo.bomName ? <bdi>{wo.bomName}</bdi> : t("notAvailable")}
                                </td>
                                <td className={`py-3 px-4 text-sm hidden md:table-cell ${theme.textMuted}`}>
                                    {wo.workOrderOwner ? <bdi>{wo.workOrderOwner}</bdi> : t("notAvailable")}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>

            <ImageLightbox
                src={enlargedImageSrc}
                images={[...new Set(workOrders.map((wo) => recordImageSrc(wo)).filter(Boolean))]}
                onClose={() => setEnlargedImageSrc(null)}
            />
        </div>
    );
};

export default WorkOrderTable;