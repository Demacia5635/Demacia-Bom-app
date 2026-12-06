import { useSyncExternalStore } from "react";
import { AlertTriangle } from "lucide-react";
import { currentToasts, dismissToast, subscribeToasts } from "../../shared/util/misc/toast";

const KIND_CLASS = {
  error: "bg-red-700 text-white",
  success: "bg-emerald-700 text-white",
  info: "bg-zinc-800 text-zinc-100",
} as const;

/** The toasts (shared/util/misc/toast.ts), stacked at the bottom right; a click closes one. An error's leads with ⚠. */
export default function Toasts() {
  const toasts = useSyncExternalStore(subscribeToasts, currentToasts);
  if (toasts.length === 0) return null;
  return (
    <div className="print:hidden fixed bottom-4 end-4 start-4 sm:start-auto z-[1000000] flex flex-col items-stretch sm:items-end gap-2 pointer-events-none">
      {toasts.map((t) => (
        <button
          key={t.id}
          type="button"
          role={t.kind === "error" ? "alert" : "status"}
          onClick={() => dismissToast(t.id)}
          title="Close"
          className={`pointer-events-auto max-w-sm text-start rounded-lg px-4 py-2.5 text-sm shadow-lg whitespace-pre-line flex items-start gap-2 ${KIND_CLASS[t.kind]}`}
        >
          {t.kind === "error" && <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />}
          <span className="min-w-0">
            {t.message}
            {t.detail && <span dir="ltr" className="block mt-1 text-[11px] font-mono opacity-70 break-all">{t.detail}</span>}
          </span>
        </button>
      ))}
    </div>
  );
}
