import { useSyncExternalStore } from "react";
import { AlertTriangle } from "lucide-react";
import { currentToasts, dismissToast, pinToast, subscribeToasts } from "../../shared/util/misc/toast";
import { strings } from "./components.strings";
import ErrorMessage from "../../shared/components/ErrorMessage";

const KIND_CLASS = {
  error: "bg-red-700 text-white",
  success: "bg-emerald-700 text-white",
  info: "bg-zinc-800 text-zinc-100",
} as const;

/** The toasts (shared/util/misc/toast.ts), stacked at the bottom right; a click closes one. An error's leads with ⚠. */
export default function Toasts() {
  const t = strings.useT();
  const toasts = useSyncExternalStore(subscribeToasts, currentToasts);
  if (toasts.length === 0) return null;
  return (
    <div className="print:hidden fixed bottom-4 end-4 start-4 sm:start-auto z-[1000000] flex flex-col items-stretch sm:items-end gap-2 pointer-events-none">
      {toasts.map((toast) => (
        // A div, not a button: an error's text may hold a link (the issues folder, ErrorMessage).
        <div
          key={toast.id}
          role={toast.kind === "error" ? "alert" : "status"}
          tabIndex={0}
          onClick={() => dismissToast(toast.id)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " " || e.key === "Escape") {
              e.preventDefault();
              dismissToast(toast.id);
            }
          }}
          title={t("close")}
          className={`pointer-events-auto cursor-pointer max-w-sm text-start rounded-lg px-4 py-2.5 text-sm shadow-lg whitespace-pre-line flex items-start gap-2 ${KIND_CLASS[toast.kind]}`}
        >
          {toast.kind === "error" && <AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />}
          {/* A long word (e.g. a G-code line quoted by the processor) breaks instead of running out of the toast. */}
          <span className="min-w-0 [overflow-wrap:anywhere]">
            {toast.kind === "error" ? <ErrorMessage text={toast.message} detail={toast.detail} onDetailsOpen={() => pinToast(toast.id)} /> : toast.message}
            {toast.detail && <span dir="ltr" className="block mt-1 text-[11px] font-mono opacity-70 break-all">{toast.detail}</span>}
          </span>
        </div>
      ))}
    </div>
  );
}
