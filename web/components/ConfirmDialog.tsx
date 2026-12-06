import { useEffect, useRef, type ReactNode } from "react";
import { useThemeSync } from "../hooks/useThemeSync";
import { strings } from "./components.strings";

/**
 * A yes/no question over the page: [<confirm>] [Cancel]. Esc, Cancel or a
 * click on the dimmed page around it cancels; Cancel has the focus, so Enter
 * never confirms by accident. `danger` makes the confirm button red.
 * `secondaryLabel` + `onSecondary` add a third choice between the two.
 */
export default function ConfirmDialog({
  title,
  children,
  confirmLabel,
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
  secondaryLabel,
  onSecondary,
}: {
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}) {
  const t = strings.useT();
  const { isLight } = useThemeSync();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const onCancelRef = useRef(onCancel);
  useEffect(() => {
    onCancelRef.current = onCancel;
  });
  useEffect(() => {
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancelRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-dialog-title"
      className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onCancel();
      }}
    >
      <div className={`w-full ${secondaryLabel ? "max-w-lg" : "max-w-md"} rounded-xl border p-5 shadow-2xl ${isLight ? "bg-white border-zinc-200 text-zinc-900" : "bg-zinc-900 border-zinc-800 text-zinc-100"}`}>
        <h2 id="confirm-dialog-title" className="text-base font-semibold leading-snug">
          {title}
        </h2>
        {children && <div className={`mt-2 text-sm leading-relaxed ${isLight ? "text-zinc-600" : "text-zinc-300"}`}>{children}</div>}
        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${danger ? "bg-red-600 hover:bg-red-500" : "bg-blue-600 hover:bg-blue-500"}`}
          >
            {confirmLabel}
          </button>
          {secondaryLabel && onSecondary && (
            <button
              type="button"
              onClick={onSecondary}
              disabled={busy}
              className={`rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-50 ${isLight ? "border-blue-300 text-blue-700 hover:bg-blue-50" : "border-blue-500/50 text-blue-300 hover:bg-blue-500/10"}`}
            >
              {secondaryLabel}
            </button>
          )}
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            disabled={busy}
            className={`rounded-lg border px-4 py-2 text-sm font-semibold disabled:opacity-50 ${isLight ? "border-zinc-300 text-zinc-700 hover:bg-zinc-100" : "border-zinc-700 text-zinc-200 hover:bg-zinc-800"}`}
          >
            {t("cancel")}
          </button>
        </div>
      </div>
    </div>
  );
}
