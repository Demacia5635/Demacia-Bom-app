/**
 * "Checking Onshape for changes": what Publish BOM shows while it checks,
 * before anything else (the user's order, 2026-12-02). Onshape read again
 * (edits kept), then the conflicts dialog only if there are clashes, then the
 * database's catalog numbers and the parts' shapes; then the large Publish
 * BOM dialog, once. Each step shows whether it's done, running (with a count
 * and a bar for the slow ones) or still to come. Existing step wording.
 */
import { Check, LoaderCircle } from "lucide-react";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import ProgressBar from "../header/ProgressBar";
import { useReturnFocus } from "../../hooks/useReturnFocus";
import { useLanguage } from "../../../i18n/language";
import { tBomUi as t } from "../../../i18n/texts/bomComponents";
import { tCommon } from "../../../i18n/texts/common";

interface CheckingStep {
  text: string;
  state: "done" | "running" | "waiting";
  /** For the slow steps: how far it is (a count and a bar). */
  done?: number;
  total?: number;
  /** The item being read now. */
  current?: string;
}

export default function PublishCheckingModal({ steps, onCancel }: { steps: CheckingStep[]; onCancel: () => void }) {
  useReturnFocus();
  useLanguage();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onCancel();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return createPortal(
    <div className="publish-modal-overlay" onClick={onCancel}>
      <div className="publish-modal publish-checking-modal" role="dialog" aria-modal="true" aria-label={t("checkingOnshape")} onClick={(e) => e.stopPropagation()}>
        <div className="publish-modal-header">
          <h2>{t("checkingOnshape")}</h2>
        </div>
        <div className="publish-modal-form">
          <div className="publish-progress" role="status" aria-live="polite">
            {steps.map((step) => {
              const counted = step.state === "running" && step.total !== undefined && step.total > 0;
              return (
                <div key={step.text} className={`publish-checking-step publish-checking-${step.state}`}>
                  <span className="flex items-center gap-2">
                    {step.state === "done" ? (
                      <Check size={14} className="shrink-0" aria-label={t("stepDone")} />
                    ) : step.state === "running" ? (
                      <LoaderCircle size={14} className="animate-spin shrink-0" aria-hidden="true" />
                    ) : (
                      <span className="publish-checking-dot shrink-0" aria-hidden="true" />
                    )}
                    <span className="min-w-0 flex-1">{step.text}</span>
                    {counted && (
                      <span className="shrink-0 tabular-nums" dir="ltr">
                        {Math.min(step.done ?? 0, step.total ?? 0)} / {step.total}
                      </span>
                    )}
                  </span>
                  {counted && (
                    <ProgressBar done={step.done ?? 0} total={step.total ?? 0} trackClassName="publish-progress-track" barClassName="publish-progress-bar" />
                  )}
                  {step.state === "running" && step.current && <div className="publish-progress-step truncate">{step.current}</div>}
                </div>
              );
            })}
          </div>
          <div className="publish-modal-actions">
            <button type="button" className="publish-btn-secondary" onClick={onCancel} title={t("closeEsc")}>
              {tCommon("cancel")}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
