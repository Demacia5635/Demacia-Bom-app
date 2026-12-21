import { showErrorToast } from "../../../util/errorToast";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import ConfirmDialog from "../../../components/ConfirmDialog";
import { isAdmin, useSession } from "../../../auth/auth";
import { useAdminAccess } from "../../../auth/adminUnlock";
import type { WorkOrderModel } from "../../../../shared/util/misc/models";
import { notifyDeletesChanged } from "../../../util/workOrders/pendingDeletes";
import { showToast } from "../../../../shared/util/misc/toast";
import { useThemeSync } from "../../../hooks/useThemeSync";
import { isolate } from "../../../../shared/i18n/language";
import { strings } from "../workOrder.strings";
import {
  acceptDelete,
  acceptedToast,
  DELETE_TEXTS,
  deleteQuestion,
  deleteWorkOrder,
  deletionBanner,
  denyDelete,
  restoredToast,
  deniedToast,
  type WorkOrderDeletion,
} from "../../../util/workOrders/workOrderDeletion";
import { workOrderTitle } from "../../../util/workOrders/workOrderAddress";

/**
 * The red "Delete" button and its question. A member's Delete asks the admin;
 * the admin's (signed in as the admin account) deletes at once, restorable
 * for 30 days. Then back to the work-order list, where it's no longer listed.
 */
export function DeleteWorkOrderButton({ workOrder }: { workOrder: WorkOrderModel }) {
  const t = strings.useT();
  const navigate = useNavigate();
  const asAdmin = isAdmin(useSession());
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const texts = asAdmin ? DELETE_TEXTS.admin : DELETE_TEXTS.member;
  const name = workOrderTitle(workOrder);

  const confirm = async () => {
    setBusy(true);
    try {
      await deleteWorkOrder(workOrder.id);
      showToast(texts.done, "success");
      notifyDeletesChanged();
      navigate("/workorders");
    } catch (err) {
      showErrorToast(t("couldntDelete", { name: isolate(name) }), err, "Deleting a work order");
      setBusy(false);
      setAsking(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setAsking(true)}
        // Same height as the header's other buttons (h-8), text centred.
        className="inline-flex h-8 items-center justify-center rounded-lg border border-red-500/60 px-3 text-xs font-semibold tracking-wide whitespace-nowrap text-red-500 hover:bg-red-500/10"
      >
        {t("delete")}
      </button>
      {asking && (
        <ConfirmDialog title={deleteQuestion(name)} confirmLabel={t("delete")} danger busy={busy} onConfirm={() => void confirm()} onCancel={() => setAsking(false)}>
          {texts.body}
        </ConfirmDialog>
      )}
    </>
  );
}

/**
 * The banner on a hidden work order (read-only): waiting for the admin, or
 * deleted. The admin also gets [Accept deletion] (while waiting) and [Restore].
 */
export function DeletionBanner({
  workOrder,
  deletion,
  onChange,
}: {
  workOrder: WorkOrderModel;
  deletion: WorkOrderDeletion;
  onChange: (deletion: WorkOrderDeletion | null) => void;
}) {
  const t = strings.useT();
  const { allowed: admin } = useAdminAccess();
  const { isLight } = useThemeSync();
  const [busy, setBusy] = useState(false);
  const name = workOrderTitle(workOrder);

  const run = async (action: "accept" | "restore") => {
    setBusy(true);
    try {
      if (action === "accept") {
        const r = await acceptDelete(workOrder.id);
        showToast(acceptedToast(name, r?.deletion?.purgeAt), "success");
        onChange(r?.deletion ?? { ...deletion, state: "deleted" });
      } else {
        await denyDelete(workOrder.id);
        showToast(deletion.state === "pending" ? deniedToast(name) : restoredToast(name), "success");
        onChange(null);
      }
      notifyDeletesChanged();
    } catch (err) {
      showErrorToast(t(action === "accept" ? "couldntDelete" : "couldntRestore", { name: isolate(name) }), err, action === "accept" ? "Accepting a delete" : "Restoring");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div role="status" className="mb-4 flex flex-col sm:flex-row sm:items-center gap-3 rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-sm">
      <span className={`flex-1 font-medium ${isLight ? "text-amber-800" : "text-amber-300"}`}>{deletionBanner(deletion)}</span>
      {admin && (
        <span className="flex gap-2 shrink-0">
          {deletion.state === "pending" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => void run("accept")}
              className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50"
            >
              {t("acceptDeletion")}
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => void run("restore")}
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
          >
            {t("restore")}
          </button>
        </span>
      )}
    </div>
  );
}
