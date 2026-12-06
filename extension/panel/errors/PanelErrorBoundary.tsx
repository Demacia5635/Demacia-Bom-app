/**
 * When the panel itself crashes while drawing (a bug), it shows this instead
 * of going blank (6.1.5): the plain words, the technical line for the
 * screenshot (the error's kind and the panel version, never its message or
 * stack), and Reload. The error is still logged in the console.
 */
import { Component, type ReactNode } from "react";
import ErrorLines from "./ErrorLines";
import { describePanelError, errorText } from "./panelError";
import { useLanguage } from "../i18n/language";
import { tApp } from "../i18n/texts/app";

export default class PanelErrorBoundary extends Component<{ children: ReactNode }, { failed: unknown }> {
  state = { failed: null as unknown };

  static getDerivedStateFromError(error: unknown) {
    return { failed: error ?? new Error("unknown") };
  }

  componentDidCatch(error: unknown) {
    console.error("[panel] crashed while drawing:", error);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <Crashed error={this.state.failed} />;
  }
}

/** What the boundary shows (a function, so the language switch redraws it). */
function Crashed({ error }: { error: unknown }) {
  useLanguage();
  return (
    <div className="p-4" role="alert">
      <h1 className="text-base font-bold mb-3">Demacia BOM</h1>
      <p className="text-sm mb-3 panel-error-alert">
        <ErrorLines text={errorText(describePanelError(error, "Showing the panel"))} icon />
      </p>
      <button
        type="button"
        onClick={() => location.reload()}
        className="px-3 py-1.5 text-xs font-semibold rounded-md bg-blue-600 hover:bg-blue-500 text-white"
      >
        {tApp("reloadPanel")}
      </button>
    </div>
  );
}
