/**
 * "Publish all" for a Part Studio (the user's request, 2026-12-06): one
 * confirm listing every card it publishes (name, catalog number, revision
 * change, the edits written to Onshape) and the ones it skips and why; then
 * its progress, stoppable; then what happened to each. Each part is
 * published as a single Publish would (publishPart), one after another.
 * "Publish ready" publishes only the parts with no warning or problem, with
 * no tick needed; the others are marked ⚠ and stay as they are.
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { PublishCheck } from "../bom/components/dialogs/PublishBomModel";
import { useReturnFocus } from "../bom/hooks/useReturnFocus";
import type AssemblyBomRow from "../bom/models/assemblyBomRow";
import { DATABASE_ONLY_FIELDS, FIELD_LABELS } from "../bom/rows/rowRules";
import ErrorLines from "../errors/ErrorLines";
import { revisionNote, type CardFacts, type PublishAllPlan } from "./partCards";
import { useLanguage } from "../i18n/language";
import { tCommon } from "../i18n/texts/common";
import { tPs as t } from "../i18n/texts/partStudio";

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
  held,
  parts,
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
  /** The parts with a warning or a problem (left out by Publish ready); null while checking. */
  held: ReadonlySet<string> | null;
  /** The parts being published, once started (all of plan.ready, or the ready ones). */
  parts: AssemblyBomRow[] | null;
  checking: boolean;
  /** While publishing, else null. */
  run: PublishAllRun | null;
  /** When it's done (or stopped), else null. */
  results: PublishAllResult[] | null;
  onCancel: () => void;
  /** `onlyReady`: Publish ready (only the parts with nothing to check). */
  onPublish: (onlyReady: boolean) => void;
  onStop: () => void;
}) {
  useReturnFocus();
  useLanguage(); // redraws on ENG / עבר
  const needsAck = checks.some((c) => c.kind !== "note");
  const [ack, setAck] = useState(false);
  const running = run !== null;
  const done = results !== null && !running;
  const canPublish = !checking && !running && !done && plan.ready.length > 0 && (!needsAck || ack);
  const readyCount = held ? plan.ready.length - plan.ready.filter((r) => held.has(r.id)).length : 0;
  /** Offered only when it differs from Publish all: some parts held back, some not. */
  const offerReady = held !== null && held.size > 0 && readyCount > 0;
  const canPublishReady = offerReady && !running && !done;
  const publishing = parts ?? plan.ready;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !running) {
        e.preventDefault();
        onCancel();
      }
      if (e.key === "Enter" && e.ctrlKey && !e.altKey && canPublish) {
        e.preventDefault();
        onPublish(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [running, canPublish, onCancel, onPublish]);

  const failed = results?.filter((r) => !r.ok) ?? [];
  const published = results?.filter((r) => r.ok) ?? [];
  const notReached = done ? publishing.length - (results?.length ?? 0) : 0;
  const leftOut = done ? plan.ready.length - publishing.length : 0;

  return createPortal(
    <div className="publish-modal-overlay" onClick={running ? undefined : onCancel}>
      <div className="publish-modal ps-publish-modal ps-publish-all" role="dialog" aria-modal="true" aria-label={t("publishAll")} onClick={(e) => e.stopPropagation()}>
        <div className="publish-modal-header">
          <h2>{done ? t("publishAllDone") : t(plan.ready.length === 1 ? "confirmOne" : "confirmMany", { n: plan.ready.length })}</h2>
        </div>
        <div className="publish-modal-form">
          {done ? (
            <>
              <p className="ps-confirm-lead">
                {t("doneLead", { ok: published.length, total: publishing.length })}
                {failed.length > 0 ? t("failedCount", { n: failed.length }) : ""}
                {notReached > 0 ? t("doneNotStarted", { n: notReached }) : ""}.
                {leftOut > 0 ? ` ${t("doneLeftOut", { n: leftOut })}` : ""}
              </p>
              <ul className="ps-summary ps-results">
                {results!.map((r) => (
                  <li key={r.rowId} className={r.ok ? undefined : "ps-result-failed"}>
                    {r.ok ? "✓" : "✕"} <bdi>{r.name}</bdi>
                    {r.message && (
                      <div className="ps-muted ps-note">
                        <ErrorLines text={r.message} />
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <>
              <p className="ps-confirm-lead">
                {t("allLead")}
              </p>
              <ul className="ps-summary ps-all-list">
                {plan.ready.map((row) => {
                  const rev = revisionNote(row, factsOf(row));
                  const toOnshape = (row.modified ?? []).filter((f) => !DATABASE_ONLY_FIELDS.has(f) && !row.vendor);
                  const current = run !== null && publishing[run.index]?.id === row.id;
                  const warned = held?.has(row.id);
                  return (
                    <li key={row.id} className={current ? "ps-all-current" : undefined}>
                      {warned && (
                        <span className="ps-held" title={t("heldTitle")}>
                          ⚠{" "}
                        </span>
                      )}
                      <b>
                        <bdi>{row.name}</bdi>
                      </b>{" "}
                      <bdi className="ps-mono-inline">{row.catalogNumber}</bdi>
                      <span className="ps-muted">
                        {" · "}
                        {row.source !== "db" ? t("isNew") : rev.next ? t("revisionChange", { now: rev.now, next: rev.next }) : t("revisionStays", { now: rev.now })}
                        {toOnshape.length > 0 ? ` · ${t("toOnshape", { fields: toOnshape.map((f) => FIELD_LABELS[f] ?? f).join(", ") })}` : ""}
                      </span>
                    </li>
                  );
                })}
              </ul>
              {plan.skipped.length > 0 && (
                <>
                  <div className="publish-checks-title">{t("skipped", { n: plan.skipped.length })}</div>
                  <ul className="ps-summary ps-skipped">
                    {plan.skipped.map(({ row, why }) => (
                      <li key={row.id}>
                        <bdi>{row.name}</bdi> <bdi className="ps-mono-inline">{row.catalogNumber}</bdi>
                        <div className="ps-muted ps-note">{why}</div>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {(checking || checks.length > 0) && (
                <div className="publish-checks" aria-label={t("numbersCheckLabel")}>
                  <div className="publish-checks-title">{t("numbersTitle")}</div>
                  <ul>
                    {checks.map((c, i) => (
                      <li key={i} className={`publish-check publish-check-${c.kind}`}>
                        {c.text}
                      </li>
                    ))}
                    {checking && <li className="publish-check publish-check-note">{t("numbersChecking")}</li>}
                  </ul>
                  {needsAck && (
                    <label className="publish-checks-ack">
                      <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} disabled={running} />
                      {t("publishAnyway")}
                    </label>
                  )}
                </div>
              )}
              {run && (
                <div className="publish-progress" role="status" aria-live="polite">
                  <span className="ps-spinner" aria-hidden="true" /> {t("progress", { i: run.index + 1, total: run.total, name: run.name, step: run.step })}
                  {run.stopping && ` ${t("stoppingAfter")}`}
                </div>
              )}
            </>
          )}

          <div className="publish-modal-actions">
            {done ? (
              <button type="button" className="publish-btn-primary" autoFocus onClick={onCancel}>
                {tCommon("close")}
              </button>
            ) : running ? (
              <button type="button" className="publish-btn-secondary" onClick={onStop} disabled={run.stopping} title={t("stopTitle")}>
                {run.stopping ? t("stopping") : t("stop")}
              </button>
            ) : (
              <>
                <button type="button" className="publish-btn-secondary" onClick={onCancel} title={t("closeEsc")}>
                  {tCommon("cancel")}
                </button>
                {offerReady && (
                  <button
                    type="button"
                    className="publish-btn-secondary"
                    disabled={!canPublishReady}
                    onClick={() => onPublish(true)}
                    title={t("publishReadyTitle")}
                  >
                    {t("publishReady", { n: readyCount })}
                  </button>
                )}
                <button type="button" className="publish-btn-primary" autoFocus disabled={!canPublish} onClick={() => onPublish(false)} title={t("publishThemAllTitle")}>
                  {t("publishN", { n: plan.ready.length })}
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
