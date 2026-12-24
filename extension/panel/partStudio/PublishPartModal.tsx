/**
 * "Publish to BOM" for one part of a Part Studio: a short confirm of what
 * will be saved (the approved mockup, 2026-12-06), in the Publish BOM
 * dialog's look. A catalog number already used by another saved item needs
 * a tick ("warn, then replace", as Publish BOM).
 */
import { Fragment, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { UsedInBom } from "../bom/api/bomApi";
import type { PublishCheck } from "../bom/components/dialogs/PublishBomModel";
import { useReturnFocus } from "../bom/hooks/useReturnFocus";
import type AssemblyBomRow from "../bom/models/assemblyBomRow";
import { DATABASE_ONLY_FIELDS, FIELD_LABELS, isStandardRow } from "../bom/rows/rowRules";
import { rowDesignerText } from "../bom/rows/designer";
import { cardChanges, formatMass, revisionNote, type CardFacts } from "./partCards";
import ErrorLines from "../errors/ErrorLines";
import { useLanguage } from "../i18n/language";
import { tCommon } from "../i18n/texts/common";
import { tPs as t } from "../i18n/texts/partStudio";

/** A sentence with {x} / {y} drawn as the given nodes (bold names and numbers), in either language. */
function withNodes(text: string, nodes: Record<string, ReactNode>): ReactNode {
  return text.split(/\{(\w+)\}/).map((part, i) => <Fragment key={i}>{i % 2 ? (nodes[part] ?? `{${part}}`) : part}</Fragment>);
}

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
  useLanguage(); // redraws on ENG / עבר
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
      <div className="publish-modal ps-publish-modal" role="dialog" aria-modal="true" aria-label={t("publishNamed", { name: row.name })} onClick={(e) => e.stopPropagation()}>
        <div className="publish-modal-header">
          <h2>{t("publishQuestion", { name: row.name })}</h2>
        </div>
        <div className="publish-modal-form">
          <p className="ps-confirm-lead">
            {withNodes(
              fresh
                ? t(standard ? "savesNewStandard" : "savesNew")
                : revision.next
                  ? t("updatesNext", { now: revision.now })
                  : t(standard ? "updatesStaysStandard" : "updatesStays", { now: revision.now }),
              {
                x: (
                  <b>
                    <bdi>{row.catalogNumber || row.name}</bdi>
                  </b>
                ),
                y: (
                  <b>
                    <bdi>{revision.next}</bdi>
                  </b>
                ),
              }
            )}
          </p>
          <ul className="ps-summary">
            {fresh
              ? (["name", "catalogNumber", "material", "engineer"] as const)
                  // A bought part's designer as the card shows it (its producer, "Standard Item").
                  .map((f) => [f, f === "engineer" && isStandardRow(row) ? rowDesignerText(row) : String(row[f] ?? "")] as const)
                  .filter(([, text]) => text.trim())
                  .map(([f, text]) => (
                    <li key={f}>
                      <span className="ps-muted">{FIELD_LABELS[f]}:</span> <bdi>{text}</bdi>
                    </li>
                  ))
              : changes.map((c) => (
                  <li key={c.field}>
                    <span className="ps-muted">{c.label}:</span>{" "}
                    <s>
                      <bdi>{c.from}</bdi>
                    </s>{" "}
                    → <b><bdi>{c.to}</bdi></b>
                    {c.note && <div className="publish-change-note">⚠ {c.note}</div>}
                  </li>
                ))}
            {!fresh && changes.length === 0 && <li className="ps-muted">{t(facts.modelChanged ? "noFieldChangesStudio" : "noFieldChanges")}</li>}
            <li>
              <span className="ps-muted">{t("massAndSize")}</span> {row.massUnknown ? t("massKept") : <bdi>{formatMass(row.mass)}</bdi>}
              {row.size ? (
                <>
                  {" · "}
                  <bdi>{row.size}</bdi>
                </>
              ) : (
                ""
              )}{" "}
              {/* Its own direction: after the left-to-right mass and size, "(מ-Onshape)" keeps its brackets. */}
              <bdi>{t("fromOnshapeNote")}</bdi>
            </li>
            <li>
              <span className="ps-muted">{t("filesLabel")}</span>{" "}
              {files.length ? t("filesPlusPicture", { files: files.length === 2 ? t("filesAnd", { a: String(files[0]), b: String(files[1]) }) : String(files[0]) }) : t("pictureOnly")}{" "}
              {t(fresh || facts.modelChanged ? "filesMadeNow" : "filesKept")}
            </li>
            {toOnshape.length > 0 && (
              <li>
                <span className="ps-muted">Onshape:</span> {t("writtenToPart", { fields: toOnshape.map((f) => FIELD_LABELS[f] ?? f).join(", ") })}
              </li>
            )}
            <li>
              <span className="ps-muted">{t("bomsLabel")}</span>{" "}
              {usedIn === null
                ? t("bomsUnknown")
                : usedIn.length
                  ? t("bomsListed", { list: usedIn.map((b) => `${b.name || t("noName")} ${b.catalogNumber}`.trim()).join(", ") })
                  : t("bomsNone")}
            </li>
          </ul>

          {(checking || checks.length > 0) && (
            <div className="publish-checks" aria-label={t("numberCheckLabel")}>
              <div className="publish-checks-title">{t("numberTitle")}</div>
              <ul>
                {checks.map((c, i) => (
                  <li key={i} className={`publish-check publish-check-${c.kind}`}>
                    {c.text}
                  </li>
                ))}
                {checking && <li className="publish-check publish-check-note">{t("numberChecking")}</li>}
              </ul>
              {needsAck && (
                <label className="publish-checks-ack">
                  <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} disabled={publishing !== null} />
                  {t("publishAnyway")}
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
            <button type="button" className="publish-btn-secondary" onClick={onCancel} disabled={publishing !== null} title={t("closeEsc")}>
              {tCommon("cancel")}
            </button>
            <button type="button" className="publish-btn-primary" autoFocus disabled={!canPublish} onClick={onPublish} title={t("publishTitle")}>
              {publishing !== null ? t("publishing") : t("publish")}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
