/**
 * "Publish to BOM" for one part of a Part Studio: a short confirm of what
 * will be saved (the approved mockup, 2026-12-06), in the Publish BOM
 * dialog's look. A catalog number already used by another saved item needs
 * a tick ("warn, then replace", as Publish BOM).
 */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { UsedInBom } from "../bom/api/bomApi";
import type { PublishCheck } from "../bom/components/dialogs/PublishBomModel";
import { useReturnFocus } from "../bom/hooks/useReturnFocus";
import type AssemblyBomRow from "../bom/models/assemblyBomRow";
import { DATABASE_ONLY_FIELDS, FIELD_LABELS, isStandardRow } from "../bom/rows/rowRules";
import { cardChanges, formatMass, revisionNote, type CardFacts } from "./partCards";
import ErrorLines from "../errors/ErrorLines";

export default function PublishPartModal({
  row,
  facts,
  usedIn,
  checks,
  checking,
  publishing,
  error,
  onCancel,
  onPublish,
}: {
  row: AssemblyBomRow;
  facts: CardFacts;
  usedIn: UsedInBom[] | null;
  checks: PublishCheck[];
  /** Still checking the database for its catalog number. */
  checking: boolean;
  /** The step it's on while publishing, else null. */
  publishing: string | null;
  error: string | null;
  onCancel: () => void;
  onPublish: () => void;
}) {
  useReturnFocus();
  const needsAck = checks.some((c) => c.kind !== "note");
  const [ack, setAck] = useState(false);
  const canPublish = !checking && publishing === null && (!needsAck || ack);
  const standard = isStandardRow(row);
  const changes = cardChanges(row, facts);
  const revision = revisionNote(row, facts);
  const files = standard ? [] : [row.wantStl && "STL", row.wantParasolid && "Parasolid"].filter(Boolean);
  const toOnshape = (row.modified ?? []).filter((f) => !DATABASE_ONLY_FIELDS.has(f) && !row.vendor);
  const fresh = row.source !== "db";

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && publishing === null) {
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
  }, [publishing, canPublish, onCancel, onPublish]);

  return createPortal(
    <div className="publish-modal-overlay" onClick={publishing === null ? onCancel : undefined}>
      <div className="publish-modal ps-publish-modal" role="dialog" aria-modal="true" aria-label={`Publish ${row.name}`} onClick={(e) => e.stopPropagation()}>
        <div className="publish-modal-header">
          <h2>Publish “{row.name}”?</h2>
        </div>
        <div className="publish-modal-form">
          <p className="ps-confirm-lead">
            {fresh ? (
              <>
                Saves <b>{row.catalogNumber || row.name}</b> as a new part{standard ? " (standard)" : ", revision 1"}.
              </>
            ) : (
              <>
                Updates the saved part <b>{row.catalogNumber || row.name}</b>
                {revision.next ? (
                  <>
                    : revision {revision.now} → <b>{revision.next}</b> (its shape changed).
                  </>
                ) : (
                  <>. Its revision stays {revision.now}{standard ? "" : " (its shape didn't change)"}.</>
                )}
              </>
            )}
          </p>
          <ul className="ps-summary">
            {fresh
              ? (["name", "catalogNumber", "description", "material", "engineer"] as const)
                  .filter((f) => String(row[f] ?? "").trim())
                  .map((f) => (
                    <li key={f}>
                      <span className="ps-muted">{FIELD_LABELS[f]}:</span> {String(row[f])}
                    </li>
                  ))
              : changes.map((c) => (
                  <li key={c.field}>
                    <span className="ps-muted">{c.label}:</span> <s>{c.from}</s> → <b>{c.to}</b>
                    {c.note && <div className="publish-change-note">⚠ {c.note}</div>}
                  </li>
                ))}
            {!fresh && changes.length === 0 && <li className="ps-muted">No field changes{facts.modelChanged ? "; its Part Studio changed" : ""}.</li>}
            <li>
              <span className="ps-muted">Mass and size:</span> {row.massUnknown ? "the saved mass is kept (Onshape didn't give one)" : formatMass(row.mass)}
              {row.size ? ` · ${row.size}` : ""} (from Onshape)
            </li>
            <li>
              <span className="ps-muted">Files:</span>{" "}
              {files.length ? `${files.join(" and ")}, plus a picture` : "a picture only"}
              {fresh || facts.modelChanged ? " (made now)" : " (kept: the model didn't change)"}
            </li>
            {toOnshape.length > 0 && (
              <li>
                <span className="ps-muted">Onshape:</span> {toOnshape.map((f) => FIELD_LABELS[f] ?? f).join(", ")} written to the part too
              </li>
            )}
            <li>
              <span className="ps-muted">BOMs:</span>{" "}
              {usedIn === null
                ? "every BOM that lists it shows the new values (no BOM line is added)"
                : usedIn.length
                  ? `${usedIn.map((b) => `${b.name || "(no name)"} ${b.catalogNumber}`.trim()).join(", ")} show the new values (no BOM line is added)`
                  : "not in a BOM yet; it joins one when an assembly that uses it is published"}
            </li>
          </ul>

          {(checking || checks.length > 0) && (
            <div className="publish-checks" aria-label="Catalog number to check before publishing">
              <div className="publish-checks-title">Catalog number</div>
              <ul>
                {checks.map((c, i) => (
                  <li key={i} className={`publish-check publish-check-${c.kind}`}>
                    {c.text}
                  </li>
                ))}
                {checking && <li className="publish-check publish-check-note">Checking whether this catalog number is already used in the database...</li>}
              </ul>
              {needsAck && (
                <label className="publish-checks-ack">
                  <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} disabled={publishing !== null} />
                  I understand, publish anyway
                </label>
              )}
            </div>
          )}

          {publishing !== null && (
            <div className="publish-progress" role="status" aria-live="polite">
              <span className="ps-spinner" aria-hidden="true" /> {publishing}…
            </div>
          )}
          {error && (
            <div className="publish-progress publish-progress-failed" role="alert">
              <ErrorLines text={error} icon />
            </div>
          )}

          <div className="publish-modal-actions">
            <button type="button" className="publish-btn-secondary" onClick={onCancel} disabled={publishing !== null} title="Close (Esc)">
              Cancel
            </button>
            <button type="button" className="publish-btn-primary" autoFocus disabled={!canPublish} onClick={onPublish} title="Publish (Ctrl+Enter)">
              {publishing !== null ? "Publishing..." : "Publish"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
