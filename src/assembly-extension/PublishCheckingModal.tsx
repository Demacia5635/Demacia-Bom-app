/**
 * What Publish BOM shows while it checks, before anything else (the user's
 * order, 2026-12-02): Onshape read again (edits kept), then the database's
 * catalog numbers and the parts' shapes. Then the conflicts dialog (only if
 * there are clashes), then the Publish dialog, once. Existing wording.
 */
import { LoaderCircle } from "lucide-react";
import { useEffect } from "react";
import { createPortal } from "react-dom";

export default function PublishCheckingModal({ steps, onCancel }: { steps: string[]; onCancel: () => void }) {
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
      <div className="publish-modal publish-checking-modal" onClick={(e) => e.stopPropagation()}>
        <div className="publish-modal-header">
          <h2>Publish BOM</h2>
        </div>
        <div className="publish-modal-form">
          <div className="publish-progress" role="status" aria-live="polite">
            {steps.map((step) => (
              <span key={step} className="flex items-center gap-2">
                <LoaderCircle size={14} className="animate-spin shrink-0" aria-hidden="true" />
                <span>{step}</span>
              </span>
            ))}
          </div>
          <div className="publish-modal-actions">
            <button type="button" className="publish-btn-secondary" onClick={onCancel} title="Close (Esc)">
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
