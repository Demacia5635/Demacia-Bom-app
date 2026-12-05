import { ApiRequestError, fetchFromApi } from "../../../shared/util/api/ApiService";
import { adminFetch } from "../../auth/adminUnlock";
import type { WorkOrderSummary } from "../../pages/workOrders/workOrderSummary";
import type { WorkOrderDeletion } from "../../../shared/util/misc/models";

export type { WorkOrderDeletion };

/**
 * Soft delete of work orders (M4, server/API.md). A member's Delete hides the
 * order and asks the admin ("pending"); the admin accepts (→ "deleted",
 * removed for good at purgeAt, 30 days later) or denies (it's back). The
 * admin's own Delete goes straight to "deleted". A hidden order is left out of
 * every list, but opens by link, read-only, with a banner.
 */

/** A row of #/deletes: the same fields as a /db/workOrder/summary item, plus the deletion. */
export interface DeleteItem extends WorkOrderSummary {
  name?: string;
  owner?: string;
  bomID?: string;
  createdAt?: string;
  deletion: WorkOrderDeletion;
}

/** "3 Jan 2027" (Israel time), or "" for a missing / bad date. */
export function deletionDate(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("en-GB", { timeZone: "Asia/Jerusalem", day: "numeric", month: "short", year: "numeric" });
}

/** The read-only banner on a hidden work order's page (null for a normal one). */
export function deletionBanner(deletion?: WorkOrderDeletion | null): string | null {
  if (!deletion) return null;
  if (deletion.state === "pending") return "This work order is waiting for the admin to approve its deletion.";
  const date = deletionDate(deletion.purgeAt);
  return date ? `This work order was deleted. The admin can bring it back until ${date}.` : "This work order was deleted.";
}

// ---- The texts (approved by the user) ----

/** The Delete dialog's question. */
export const deleteQuestion = (name: string) => `Delete work order “${name}”?`;

/** The Delete dialog's explanation, and the toast after: a member's Delete asks the admin; the admin's own deletes at once. */
export const DELETE_TEXTS = {
  member: {
    body: "It will be hidden right away, and the admin will be asked to approve the deletion. Until then, the admin can bring it back.",
    done: "Sent to the admin for deletion. The work order is hidden now. Ask the admin if you need it back.",
  },
  admin: {
    body: "It will be hidden right away. You can bring it back from Deletes for 30 days.",
    done: "Work order deleted. You can restore it from Deletes for 30 days.",
  },
} as const;

/** A save refused because the order was deleted meanwhile (409 WORK_ORDER_DELETED). */
export const SAVE_REFUSED_DELETED = "This work order was deleted, so your change wasn't saved. Ask the admin if you need it back.";

/** The toasts on #/deletes and on a hidden order's page. */
export const acceptedToast = (name: string, purgeAt?: string) => {
  const date = deletionDate(purgeAt);
  return date ? `“${name}” deleted. It can be restored until ${date}.` : `“${name}” deleted.`;
};
export const deniedToast = (name: string) => `Deletion denied: “${name}” is back in Work Orders.`;
export const restoredToast = (name: string) => `“${name}” restored: it's back in Work Orders.`;

/**
 * A row of the Deleted tab: "Asked by Noa · accepted by Eyal · removed for good
 * on 2 Jan 2027", or "Deleted by Eyal · …" when the admin deleted it directly.
 */
export function deletedLine(deletion: WorkOrderDeletion): string {
  const asked = deletion.requestedBy || "someone";
  const decided = deletion.decidedBy || "the admin";
  const who = deletion.requestedBy && deletion.requestedBy === deletion.decidedBy ? `Deleted by ${decided}` : `Asked by ${asked} · accepted by ${decided}`;
  const date = deletionDate(deletion.purgeAt);
  return date ? `${who} · removed for good on ${date}` : who;
}

/** A save refused because the order was deleted meanwhile (409 WORK_ORDER_DELETED). */
export const isWorkOrderDeletedError = (err: unknown): boolean =>
  err instanceof ApiRequestError && err.statusCode === 409 && err.code === "WORK_ORDER_DELETED";

const idPath = (id: string) => encodeURIComponent(id);

/** Delete (a member: asks the admin, "pending"; the admin: "deleted" at once). */
export const deleteWorkOrder = (id: string) =>
  fetchFromApi<{ id: string; deletion: WorkOrderDeletion }>(`/db/workOrder/id/${idPath(id)}`, { method: "DELETE" });

/** #/deletes: the waiting or the deleted orders, newest request first. */
export const loadDeletes = async (state: WorkOrderDeletion["state"]): Promise<DeleteItem[]> =>
  (await adminFetch<{ items?: DeleteItem[] }>(`/admin/deletes?state=${state}`)).items ?? [];

/** Accept a waiting deletion (→ "deleted"; an already deleted one is unchanged). */
export const acceptDelete = (id: string) =>
  adminFetch<{ id: string; deletion: WorkOrderDeletion }>(`/admin/deletes/${idPath(id)}/accept`, { method: "POST" });

/** Deny a waiting deletion, or restore a deleted order: it's back. */
export const denyDelete = (id: string) =>
  adminFetch<{ id: string; restored: boolean }>(`/admin/deletes/${idPath(id)}/deny`, { method: "POST" });
