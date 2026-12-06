/**
 * When the panel itself crashes while drawing (a bug), it shows this instead
 * of going blank (6.1.5): the plain words, the technical line for the
 * screenshot (the error's kind and the panel version, never its message or
 * stack), and Reload. The error is still logged in the console.
 */
import { Component, type ReactNode } from "react";
import ErrorLines from "./ErrorLines";
import { describePanelError, errorText } from "./panelError";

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
    return (
      <div className="p-4" role="alert">
        <h1 className="text-base font-bold mb-3">Demacia BOM</h1>
        <p className="text-sm mb-3 panel-error-alert">
          <ErrorLines text={errorText(describePanelError(this.state.failed, "Showing the panel"))} icon />
        </p>
        <button
          type="button"
          onClick={() => location.reload()}
          className="px-3 py-1.5 text-xs font-semibold rounded-md bg-blue-600 hover:bg-blue-500 text-white"
        >
          Reload the panel
        </button>
      </div>
    );
  }
}
