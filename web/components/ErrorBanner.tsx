import type { ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { describeError } from "../../shared/util/api/friendlyError";
import { strings } from "./components.strings";
import ErrorMessage from "../../shared/components/ErrorMessage";

/**
 * The red error box. `className` sets its size and spacing (padding, corners,
 * margins, text size), which differ between pages; `title` is a bold first line;
 * `onDismiss` adds a "Dismiss" button on the right. With `error` (what was
 * thrown) it says what happened in plain words (describeError: the server's
 * message for expected problems, "send a screenshot" plus a small technical
 * line otherwise); `action` names what was being done, for that line.
 * A warning triangle (⚠) leads it, as on every error box (the panel too).
 */
export default function ErrorBanner({ title, className = "p-4 rounded-lg", onDismiss, error, action, children }: {
  title?: string;
  className?: string;
  onDismiss?: () => void;
  error?: unknown;
  action?: string;
  children?: ReactNode;
}) {
  const t = strings.useT();
  const box = `bg-red-900/50 border border-red-500 text-red-200 ${className}`;
  const body = (
    <>
      {error !== undefined && error !== null && <ErrorText error={error} action={action ?? title ?? ""} />}
      {typeof children === "string" ? <ErrorMessage text={children} /> : children}
    </>
  );
  const icon = <AlertTriangle aria-hidden="true" className="mt-[0.2em] h-[1.1em] w-[1.1em] shrink-0 text-red-400" />;
  if (onDismiss) {
    return (
      <div className={`flex items-start justify-between gap-3 ${box}`}>
        <span className="flex items-start gap-2">
          {icon}
          <span>{body}</span>
        </span>
        <button type="button" onClick={onDismiss} className="shrink-0 text-xs font-semibold hover:underline">
          {t("dismiss")}
        </button>
      </div>
    );
  }
  return (
    <div className={`flex items-start gap-2 ${box}`}>
      {icon}
      <div className="min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        {body}
      </div>
    </div>
  );
}

/** A failure in plain words, with its small technical line when it was unexpected. */
export function ErrorText({ error, action = "" }: { error: unknown; action?: string }) {
  const d = describeError(error, action);
  return (
    <>
      <p><ErrorMessage text={d.message} detail={d.detail} /></p>
      {d.detail && <p dir="ltr" className="mt-1 text-[11px] font-mono opacity-60 break-all select-all">{d.detail}</p>}
    </>
  );
}
