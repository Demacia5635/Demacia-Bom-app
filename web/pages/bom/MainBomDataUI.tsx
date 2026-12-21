import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { type BomModel, type WorkOrderModel } from "../../../shared/util/misc/models";
import { fetchFromApi } from "../../../shared/util/api/ApiService";
import ConfirmDialog from "../../components/ConfirmDialog";
import { existingOrderBody, existingOrderQuestion, liveOrdersOf } from "./workOrderForm/existingWorkOrders";
import { createPortal } from "react-dom";
import { WorkOrderForm } from "./workOrderForm/WorkOrderForm";
import { recordImageSrc } from "../../../shared/util/parts/recordImage";
import RecordHeaderCard from "../../components/RecordHeaderCard";
import { CatalogNumber } from "../../components/CopyButton";
import HeaderTotals from "../../components/HeaderTotals";
import { useSession } from "../../auth/auth";
import { safeOnshapeUrl } from "../../../shared/util/misc/openExternal";
import { isolate, localeOf } from "../../../shared/i18n/language";
import { strings } from "./bom.strings";
import { workOrderPath } from "../../util/workOrders/workOrderAddress";

/** "21/11/26, 14:05" in Israel time (in the language's locale), or "" for no / a bad date. */
function formatPublished(iso: string | undefined): string {
  const d = iso ? new Date(iso) : null;
  if (!d || Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat(localeOf(), {
    timeZone: "Asia/Jerusalem", day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
  }).format(d);
}

// Header buttons: one height (h-8), text centred both ways (also on <a> and <Link>).
const ACTION_BUTTON = "inline-flex h-8 items-center justify-center px-3 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-semibold tracking-wide transition-all shadow-sm whitespace-nowrap";

/** The BOM page's header: the assembly, "Create Work Order" and its Onshape link. */
/** `totals`: distinct parts and the total quantity for one assembly (when the tree has loaded). */
/** The BOM page's header, one slim row; `above` (the breadcrumb) over the title, `below` (Used in, work orders) under it. */
const MainBomDataUI: React.FC<{ bom: BomModel; totals?: { parts: number; quantity: number }; above?: React.ReactNode; below?: React.ReactNode }> = ({ bom, totals, above, below }) => {
  const t = strings.useT();
  const [isCreatingWO, setCreatingWO] = useState(false);
  // Signed out: no work orders (only looking at the BOM).
  const session = useSession();
  const onshapeHref = safeOnshapeUrl(bom.onshapeURL);
  // While the work order is being created, a click on the backdrop doesn't close the form.
  const [isCreatingBusy, setCreatingBusy] = useState(false);

  const resolvedBomId = bom.id || (bom as any)._id;
  const publishedAt = formatPublished(bom.updatedAt);
  const navigate = useNavigate();
  // The BOM's live work orders, when it has some: asked about before another is made.
  const [existing, setExisting] = useState<WorkOrderModel[] | null>(null);
  const [checking, setChecking] = useState(false);

  /** Create Work Order: first, does this BOM already have one? If the check fails, the form as before. */
  const startCreate = async () => {
    setChecking(true);
    try {
      const list = await fetchFromApi<WorkOrderModel[]>(`/db/workOrder/all?bomID=${encodeURIComponent(resolvedBomId)}`);
      const live = liveOrdersOf(list, resolvedBomId);
      if (live.length > 0) setExisting(live);
      else setCreatingWO(true);
    } catch (err) {
      console.error("Couldn't check this assembly's work orders:", err);
      setCreatingWO(true);
    } finally {
      setChecking(false);
    }
  };

  return (
    <div>
      <RecordHeaderCard
        compact
        above={above}
        below={below}
        imageSrc={recordImageSrc(bom)}
        imageAlt={bom.name || t("bomThumbnail")}
        title={bom.name || t("unnamedAssembly")}
        facts={[
          { label: t("catalogNo"), value: <CatalogNumber value={bom.catalogNumber} onHover={false} /> },
          { label: t("engineer"), value: bom.engineer ? <bdi>{bom.engineer}</bdi> : t("notAvailable") },
          // When the BOM was last saved, and by whom once the server records it (QW22).
          ...(publishedAt ? [{ label: t("lastPublished"), value: bom.updatedBy ? t("publishedBy", { date: isolate(publishedAt), name: isolate(bom.updatedBy) }) : isolate(publishedAt) }] : []),
        ]}
        actions={
          <>
            {/* Work orders are for signed-in team members. */}
            {session && (
              <button onClick={() => void startCreate()} disabled={checking} className={`${ACTION_BUTTON} disabled:opacity-60`}>
                {t("createWorkOrder")}
              </button>
            )}
            {/* Only a real Onshape link (https on onshape.com) is followed. */}
            {onshapeHref && (
              <a href={onshapeHref} target="_blank" rel="noopener noreferrer" className={ACTION_BUTTON}>
                {t("openOnshapeCad")}
              </a>
            )}
          </>
        }
        middle={totals && (
          <HeaderTotals
            inline
            items={[
              { value: totals.parts, label: totals.parts === 1 ? t("partOne") : t("partMany"), title: t("partsTitle") },
              { value: totals.quantity, label: t("totalQuantity"), title: t("totalQuantityTitle") },
            ]}
          />
        )}
        comments={bom.comments}
      />

      {existing && (
        <ConfirmDialog
          title={existingOrderQuestion(existing)}
          confirmLabel={t("openWorkOrder")}
          onConfirm={() => navigate(workOrderPath(existing[0]))}
          secondaryLabel={t("createAnother")}
          onSecondary={() => {
            setExisting(null);
            setCreatingWO(true);
          }}
          onCancel={() => setExisting(null)}
        >
          {existingOrderBody()}
        </ConfirmDialog>
      )}

      {isCreatingWO && createPortal(
        <div
          onClick={() => { if (!isCreatingBusy) setCreatingWO(false); }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-2 sm:p-4"
        >
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-xl max-h-full overflow-y-auto overscroll-contain">
            <WorkOrderForm
              bomId={resolvedBomId}
              avatarID={bom.avatarID}
              onCancel={() => setCreatingWO(false)}
              onBusyChange={setCreatingBusy}
            />
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

export default MainBomDataUI;
