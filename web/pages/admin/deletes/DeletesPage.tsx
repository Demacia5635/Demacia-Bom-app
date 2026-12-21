/**
 * Work orders members asked to delete (admin, M4). A member's Delete hides the
 * order and asks here: Accept deletes it (restorable for 30 days, then the
 * database removes it), Deny brings it back. The Deleted tab lists accepted
 * ones (and the admin's own deletes) until they're removed, with Restore
 * (server: GET /api/admin/deletes, POST .../accept, .../deny).
 *
 * Route /deletes - in the sidebar's ADMIN section only (badge: how many wait).
 */
import { showErrorToast } from "../../../util/errorToast";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useThemeClasses } from "../../../hooks/useThemeClasses";
import { useDocumentTitle } from "../../../hooks/useDocumentTitle";
import ErrorBanner from "../../../components/ErrorBanner";
import { showToast } from "../../../../shared/util/misc/toast";
import { timeAgo } from "../activity/activityData";
import { summaryLine } from "../../workOrders/workOrderSummary";
import { notifyDeletesChanged } from "../../../util/workOrders/pendingDeletes";
import {
  acceptDelete,
  acceptedToast,
  deletedLine,
  deniedToast,
  denyDelete,
  loadDeletes,
  restoredToast,
  type DeleteItem,
  type WorkOrderDeletion,
} from "../../../util/workOrders/workOrderDeletion";
import { workOrderPath, workOrderTitle } from "../../../util/workOrders/workOrderAddress";

type Tab = WorkOrderDeletion["state"];

export default function DeletesPage() {
  const theme = useThemeClasses();
  useDocumentTitle("Deletes");
  const [tab, setTab] = useState<Tab>("pending");
  const [items, setItems] = useState<Record<Tab, DeleteItem[] | null>>({ pending: null, deleted: null });
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reloads, setReloads] = useState(0);

  // Both tabs, so "Waiting (N)" is right whichever is open.
  useEffect(() => {
    let cancelled = false;
    Promise.all([loadDeletes("pending"), loadDeletes("deleted")])
      .then(([pending, deleted]) => {
        if (cancelled) return;
        setItems({ pending, deleted });
        setError(null);
      })
      .catch((err) => {
        if (!cancelled) setError(err);
      });
    return () => {
      cancelled = true;
    };
  }, [reloads]);

  const act = async (item: DeleteItem, action: "accept" | "deny") => {
    const name = workOrderTitle(item);
    setBusy(item.id);
    try {
      if (action === "accept") {
        const r = await acceptDelete(item.id);
        showToast(acceptedToast(name, r?.deletion?.purgeAt), "success");
      } else {
        await denyDelete(item.id);
        showToast(item.deletion.state === "pending" ? deniedToast(name) : restoredToast(name), "success");
      }
      notifyDeletesChanged();
      setReloads((n) => n + 1);
    } catch (err) {
      showErrorToast(`Couldn't ${action === "accept" ? "delete" : "restore"} “${name}”`, err, action === "accept" ? "Accepting a delete" : "Restoring");
    } finally {
      setBusy(null);
    }
  };

  const shown = items[tab];
  const tabClass = (t: Tab) =>
    `px-3 py-1.5 text-sm font-medium rounded-md transition-colors ${tab === t ? "bg-blue-600 text-white" : `${theme.textLabel} hover:bg-zinc-500/10`}`;
  const button = "rounded-lg px-3 py-1.5 text-xs font-semibold disabled:opacity-50";

  return (
    <div className={`min-h-screen p-4 sm:p-6 transition-colors duration-200 ${theme.page}`}>
      <div className="max-w-5xl mx-auto space-y-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Deletes</h1>
          <p className={`text-xs ${theme.textMuted}`}>
            Work orders members asked to delete. Accept deletes it (it can be restored for 30 days); Deny brings it back.
          </p>
        </div>

        <div role="tablist" aria-label="Deletes" className={`inline-flex gap-1 rounded-lg border p-1 ${theme.card}`}>
          <button type="button" role="tab" aria-selected={tab === "pending"} onClick={() => setTab("pending")} className={tabClass("pending")}>
            Waiting{items.pending ? ` (${items.pending.length})` : ""}
          </button>
          <button type="button" role="tab" aria-selected={tab === "deleted"} onClick={() => setTab("deleted")} className={tabClass("deleted")}>
            Deleted
          </button>
        </div>

        {error != null && <ErrorBanner title="Couldn't load the deletes" className="p-3 rounded-lg text-sm" error={error} />}
        {!shown && !error && <p className={`text-sm ${theme.textMuted}`}>Loading…</p>}
        {shown && shown.length === 0 && (
          <p className={`text-sm ${theme.textMuted}`}>{tab === "pending" ? "Nothing is waiting for your approval." : "No deleted work orders."}</p>
        )}

        <ul className="space-y-3">
          {(shown ?? []).map((item) => {
            const d = item.deletion;
            return (
              <li key={item.id} className={`border rounded-xl p-4 flex flex-col sm:flex-row sm:items-center gap-3 ${theme.cardWithText}`}>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <Link to={workOrderPath(item)} className="font-semibold text-blue-500 hover:underline break-words">
                      {workOrderTitle(item)}
                    </Link>
                    {item.owner && <span className={`text-xs ${theme.textMuted}`}>{item.owner}</span>}
                  </div>
                  {tab === "pending" ? (
                    <>
                      <div className={`text-xs ${theme.textLabel}`}>{item.error ? item.error : summaryLine(item) || "No parts tracked"}</div>
                      <div className={`text-xs ${theme.textMuted}`} title={d.requestedAt ? new Date(d.requestedAt).toLocaleString("en-GB") : undefined}>
                        Asked by {d.requestedBy || "someone"}
                        {d.requestedAt ? ` · ${timeAgo(d.requestedAt)}` : ""}
                      </div>
                    </>
                  ) : (
                    <div className={`text-xs ${theme.textMuted}`}>{deletedLine(d)}</div>
                  )}
                </div>
                <div className="flex gap-2 shrink-0">
                  {tab === "pending" ? (
                    <>
                      <button type="button" disabled={busy === item.id} onClick={() => void act(item, "accept")} className={`${button} bg-red-600 text-white hover:bg-red-500`}>
                        Accept
                      </button>
                      <button type="button" disabled={busy === item.id} onClick={() => void act(item, "deny")} className={`${button} border ${theme.border} ${theme.textValue} hover:bg-zinc-500/10`}>
                        Deny
                      </button>
                    </>
                  ) : (
                    <button type="button" disabled={busy === item.id} onClick={() => void act(item, "deny")} className={`${button} bg-blue-600 text-white hover:bg-blue-500`}>
                      Restore
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
