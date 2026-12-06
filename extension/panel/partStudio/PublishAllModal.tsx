/**
 * "Publish all" for a Part Studio (the user's request, 2026-12-06): one
 * confirm listing every card it publishes (name, catalog number, revision
 * change, the edits written to Onshape) and the ones it skips and why; then
 * its progress, stoppable; then what happened to each. Each part is
 * published as a single Publish would (publishPart), one after another.
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { PublishCheck } from "../bom/components/dialogs/PublishBomModel";
import { useReturnFocus } from "../bom/hooks/useReturnFocus";
import type AssemblyBomRow from "../bom/models/assemblyBomRow";
import { DATABASE_ONLY_FIELDS, FIELD_LABELS } from "../bom/rows/rowRules";
import { revisionNote, type CardFacts, type PublishAllPlan } from "./partCards";

/** One part's outcome. */
export interface PublishAllResult {
  rowId: string;
  name: string;
  ok: boolean;
  /** Why it failed, or what wasn't saved (a file...). */
  message?: string;
}

export interface PublishAllRun {
  /** 0-based index of the part being published. */
  index: number;
  total: number;
  name: string;
  step: string;
  /** Stop was pressed: it ends after the current part. */
  stopping: boolean;
}

export default function PublishAllModal({
  plan,
  factsOf,
  checks,
  checking,
  run,
  results,
  onCancel,
  onPublish,
  onStop,
}: {
  plan: PublishAllPlan;
  factsOf: (row: AssemblyBomRow) => CardFacts;
  /** The catalog-number checks of the parts it publishes (each text names its part). */
  checks: PublishCheck[];
  checking: boolean;
  /** While publishing, else null. */
  run: PublishAllRun | null;
  /** When it's done (or stopped), else null. */
  results: PublishAllResult[] | null;
  onCancel: () => void;
  onPublish: () => void;
  onStop: () => void;
}) {
  useReturnFocus();
  const needsAck = checks.some((c) => c.kind !== "note");
  const [ack, setAck] = useState(false);
  const running = run !== null;
  const done = results !== null && !running;
  const canPublish = !checking && !running && !done && plan.ready.length > 0 && (!needsAck || ack);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !running) {
        e.preventDefault();
        onCancel();
      }
      if (e.key === "Enter" && e.ctrlKey && !e.altKey && canPublish) {
        e.preventDefault();
        onPublish();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [running, canPublish, onCancel, onPublish]);

  const failed = results?.filter((r) => !r.ok) ?? [];
  const published = results?.filter((r) => r.ok) ?? [];
  const notReached = done ? plan.ready.length - (results?.length ?? 0) : 0;

  return createPortal(
    <div className="publish-modal-overlay" onClick={running ? undefined : onCancel}>
      <div className="publish-modal ps-publish-modal ps-publish-all" role="dialog" aria-modal="true" aria-label="Publish all" onClick={(e) => e.stopPropagation()}>
        <div className="publish-modal-header">
          <h2>{done ? "Publish all: done" : `Publish ${plan.ready.length} part${plan.ready.length === 1 ? "" : "s"}?`}</h2>
        </div>
        <div className="publish-modal-form">
          {done ? (
            <>
              <p className="ps-confirm-lead">
                Published {published.length} of {plan.ready.length}
                {failed.length > 0 ? `; ${failed.length} failed` : ""}
                {notReached > 0 ? `; ${notReached} not started (stopped)` : ""}.
              </p>
              <ul className="ps-summary ps-results">
                {results!.map((r) => (
                  <li key={r.rowId} className={r.ok ? undefined : "ps-result-failed"}>
                    {r.ok ? "✓" : "✕"} {r.name}
                    {r.message && <div className="ps-muted ps-note">{r.message}</div>}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <p className="ps-confirm-lead">
                Saves each part's record, one after another, as its own Publish would. Every BOM that uses them shows the new values; no BOM line is added.
              </p>
              <ul className="ps-summary ps-all-list">
                {plan.ready.map((row) => {
                  const rev = revisionNote(row, factsOf(row));
                  const toOnshape = (row.modified ?? []).filter((f) => !DATABASE_ONLY_FIELDS.has(f) && !row.vendor);
                  const current = run !== null && plan.ready[run.index]?.id === row.id;
                  return (
                    <li key={row.id} className={current ? "ps-all-current" : undefined}>
                      <b>{row.name}</b> <span className="ps-mono-inline">{row.catalogNumber}</span>
                      <span className="ps-muted">
                        {" · "}
                        {row.source !== "db" ? "new" : rev.next ? `revision ${rev.now} → ${rev.next} (shape changed)` : `revision stays ${rev.now}`}
                        {toOnshape.length > 0 ? ` · to Onshape: ${toOnshape.map((f) => FIELD_LABELS[f] ?? f).join(", ")}` : ""}
                      </span>
                    </li>
                  );
                })}
              </ul>
              {plan.skipped.length > 0 && (
                <>
                  <div className="publish-checks-title">Skipped ({plan.skipped.length})</div>
                  <ul className="ps-summary ps-skipped">
                    {plan.skipped.map(({ row, why }) => (
                      <li key={row.id}>
                        {row.name} <span className="ps-mono-inline">{row.catalogNumber}</span>
                        <div className="ps-muted ps-note">{why}</div>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {(checking || checks.length > 0) && (
                <div className="publish-checks" aria-label="Catalog numbers to check before publishing">
                  <div className="publish-checks-title">Catalog numbers</div>
                  <ul>
                    {checks.map((c, i) => (
                      <li key={i} className={`publish-check publish-check-${c.kind}`}>
                        {c.text}
                      </li>
                    ))}
                    {checking && <li className="publish-check publish-check-note">Checking whether these catalog numbers are already used in the database...</li>}
                  </ul>
                  {needsAck && (
                    <label className="publish-checks-ack">
                      <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} disabled={running} />
                      I understand, publish anyway
                    </label>
                  )}
                </div>
              )}
              {run && (
                <div className="publish-progress" role="status" aria-live="polite">
                  <span className="ps-spinner" aria-hidden="true" /> {run.index + 1} of {run.total}: {run.name}, {run.step}…
                  {run.stopping && " (stopping after this part)"}
                </div>
              )}
            </>
          )}

          <div className="publish-modal-actions">
            {done ? (
              <button type="button" className="publish-btn-primary" autoFocus onClick={onCancel}>
                Close
              </button>
            ) : running ? (
              <button type="button" className="publish-btn-secondary" onClick={onStop} disabled={run.stopping} title="Stop after the part being published">
                {run.stopping ? "Stopping..." : "Stop"}
              </button>
            ) : (
              <>
                <button type="button" className="publish-btn-secondary" onClick={onCancel} title="Close (Esc)">
                  Cancel
                </button>
                <button type="button" className="publish-btn-primary" autoFocus disabled={!canPublish} onClick={onPublish} title="Publish them all (Ctrl+Enter)">
                  Publish {plan.ready.length}
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
