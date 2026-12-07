import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle } from "lucide-react";
import { describeError } from "../../shared/util/api/friendlyError";
import ErrorMessage from "../../shared/components/ErrorMessage";
import { strings } from "./components.strings";

/**
 * Catches a page that fails while it's drawn (instead of a blank page): says
 * so in plain words (describeError: "send a screenshot" with a small technical
 * line, or "the website was just updated, reload" when a page's code is gone
 * after a deploy) and offers Reload. MainLayout keys it by the page, so moving
 * to another page starts fresh.
 */
export default class ErrorBoundary extends Component<{ children: ReactNode }, { error: unknown }> {
  state: { error: unknown } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error };
  }

  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.error("A page failed while drawing:", error, info.componentStack);
  }

  render() {
    if (this.state.error === null) return this.props.children;
    const { t } = strings;
    const d = describeError(this.state.error, "Showing the page");
    return (
      <div role="alert" className="max-w-xl mx-auto mt-10 p-5 rounded-xl border border-red-500 bg-red-900/40 text-red-100 space-y-3">
        <p className="flex items-center gap-2 font-semibold">
          <AlertTriangle aria-hidden="true" className="h-5 w-5 shrink-0 text-red-300" />
          {t("pageFailed")}
        </p>
        <p><ErrorMessage text={d.message} detail={d.detail} /></p>
        {d.detail && <p dir="ltr" className="text-[11px] font-mono opacity-60 break-all select-all">{d.detail}</p>}
        <button type="button" onClick={() => location.reload()} className="rounded-lg bg-red-700 hover:bg-red-600 px-3 py-1.5 text-sm font-semibold text-white">
          {t("reload")}
        </button>
      </div>
    );
  }
}
