import { useEffect, useState } from "react";
import { adminFetch } from "../../auth/adminUnlock";

/**
 * How many work orders wait for the admin to approve their deletion (the
 * "Deletes" badge in the sidebar's ADMIN section): GET /admin/status's
 * pendingDeletes, read when `enabled` turns true (the sidebar opens, for the
 * admin) and again whenever a deletion changes here (notifyDeletesChanged).
 * null: unknown (an older server, or not loaded).
 */
const EVENT = "demacia:deletes-changed";

/** Something was deleted, accepted, denied or restored: the badge reads the count again. */
export function notifyDeletesChanged(): void {
  window.dispatchEvent(new Event(EVENT));
}

export function usePendingDeletes(enabled: boolean): number | null {
  const [count, setCount] = useState<number | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    const load = () =>
      adminFetch<{ pendingDeletes?: number }>("/admin/status")
        .then((s) => {
          if (!cancelled) setCount(typeof s?.pendingDeletes === "number" ? s.pendingDeletes : null);
        })
        .catch(() => undefined); // the badge just stays as it was
    void load();
    window.addEventListener(EVENT, load);
    return () => {
      cancelled = true;
      window.removeEventListener(EVENT, load);
    };
  }, [enabled]);
  return count;
}
