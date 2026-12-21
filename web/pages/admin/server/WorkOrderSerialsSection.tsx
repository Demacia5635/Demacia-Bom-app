/**
 * Admin, once after the release with work-order numbers (#50): numbers the
 * existing work orders, oldest first (POST /api/admin/workorders/serials).
 * "Check" is a dry run that changes nothing; "Number them" is the real run,
 * shown only after a check. Until it has run, creating a work order is
 * refused (503 SERIALS_NOT_READY). Safe to run again: only work orders still
 * without a number are numbered.
 */
import { useState } from "react";
import { adminFetch } from "../../../auth/adminUnlock";
import { errorNote } from "../../../util/errorToast";
import { useThemeClasses } from "../../../hooks/useThemeClasses";

/** The server's reply (server/services/records/workOrderSerials.ts). */
interface NumberingPlan {
  dryRun: boolean;
  alreadyNumbered: number;
  toNumber: number;
  first?: number;
  last?: number;
  orders: { id: string; name?: string; createdAt?: string; serialNumber: number }[];
  updated?: number;
}

/** Work orders listed under a check. */
const LISTED = 20;

const run = (apply: boolean) =>
  adminFetch<NumberingPlan>("/admin/workorders/serials", { method: "POST", body: JSON.stringify(apply ? { apply: true } : {}) });

const day = (iso?: string) => (iso ? new Date(iso).toLocaleDateString("en-GB", { timeZone: "Asia/Jerusalem" }) : "no date");

export default function WorkOrderSerialsSection({ className }: { className: string }) {
  const theme = useThemeClasses();
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState<NumberingPlan | null>(null);
  const [done, setDone] = useState<NumberingPlan | null>(null);
  const [error, setError] = useState<string | null>(null);

  const go = async (apply: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const result = await run(apply);
      if (apply) {
        setDone(result);
        setPlan(null);
      } else {
        setPlan(result);
        setDone(null);
      }
    } catch (err) {
      setError(errorNote(apply ? "Couldn't number the work orders" : "Couldn't check the work orders", err, "Numbering work orders"));
    } finally {
      setBusy(false);
    }
  };

  const button = "px-3 py-1.5 rounded-lg text-xs font-semibold disabled:opacity-50";
  return (
    <section className={`${className} space-y-2`}>
      <h2 className={`text-xs font-semibold uppercase tracking-wide ${theme.textMuted}`}>Work-order numbers</h2>
      <p className={`text-sm ${theme.textLabel}`}>
        Gives the existing work orders their numbers (from 1000, oldest first). New work orders can't be created until this has run. Check
        first: it changes nothing.
      </p>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={busy} onClick={() => void go(false)} className={`${button} border hover:bg-zinc-500/10 ${theme.border}`}>
          {busy && !plan ? "Checking…" : "Check (changes nothing)"}
        </button>
        {plan && plan.toNumber > 0 && (
          <button type="button" disabled={busy} onClick={() => void go(true)} className={`${button} bg-blue-600 hover:bg-blue-500 text-white`}>
            {busy ? "Numbering…" : `Number ${plan.toNumber} work order${plan.toNumber === 1 ? "" : "s"} (${plan.first}–${plan.last})`}
          </button>
        )}
      </div>
      {error && <p className="text-sm text-red-500">{error}</p>}
      {plan && (
        <div className="text-sm space-y-1">
          <p>
            {plan.toNumber === 0
              ? `Nothing to number: all ${plan.alreadyNumbered} work order${plan.alreadyNumbered === 1 ? " has" : "s have"} a number. New work orders can be created.`
              : `${plan.toNumber} work order${plan.toNumber === 1 ? "" : "s"} would get ${plan.first}–${plan.last}; ${plan.alreadyNumbered} already ha${plan.alreadyNumbered === 1 ? "s" : "ve"} one.`}
          </p>
          {plan.orders.length > 0 && (
            <ul className={`text-xs ${theme.textMuted} space-y-0.5`}>
              {plan.orders.slice(0, LISTED).map((o) => (
                <li key={o.id}>
                  <span className="font-mono tabular-nums">{o.serialNumber}</span>: <bdi>{o.name || o.id}</bdi> ({day(o.createdAt)})
                </li>
              ))}
              {plan.orders.length > LISTED && <li>…and {plan.toNumber - LISTED} more</li>}
            </ul>
          )}
        </div>
      )}
      {done && (
        <p className="text-sm text-green-500">
          ✓ Numbered {done.updated ?? 0} work order{done.updated === 1 ? "" : "s"}
          {done.toNumber > 0 ? ` (${done.first}–${done.last})` : ""}. New work orders can be created.
        </p>
      )}
    </section>
  );
}
