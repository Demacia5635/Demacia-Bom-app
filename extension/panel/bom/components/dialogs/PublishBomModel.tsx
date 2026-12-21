
import { LoaderCircle } from "lucide-react";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import ProgressBar from "../header/ProgressBar";
import { timeLeftSuffix } from "../../publish/publishTree";
import { SHORTCUTS } from "../../hooks/shortcuts";
import { useReturnFocus } from "../../hooks/useReturnFocus";
import type AssemblyBomRow from "../../models/assemblyBomRow";
import ErrorLines from "../../../errors/ErrorLines";
import { useLanguage } from "../../../i18n/language";
import { counted } from "../../../i18n/texts";
import { tBomUi as t } from "../../../i18n/texts/bomComponents";
import { tCommon } from "../../../i18n/texts/common";
import FileStatesStep from "./FileStatesStep";
import type { FileStateChoices, PendingPartFiles } from "../../publish/woFiles";

export interface PublishBomFormValues {
  name: string;
  comments: string;
  catalogNumber: string;
  /** Applied to every part/sub-assembly being published that doesn't already have an engineer set. */
  defaultEngineer: string;
}

/** Progress of a running publish, shown in the modal while it saves. */
export interface PublishProgress {
  /** Items finished (in this phase: the count restarts when the save begins). */
  done: number;
  total: number;
  /** How full the bar is, 0..1: the whole publish, with partial credit per step (publishFill.ts). */
  fill?: number;
  /** Items being worked on right now (several run at once), and what each is doing. */
  active: { name: string; step: string }[];
  /** Problems so far (files not saved, edits not written to Onshape, items not saved). */
  failed: number;
  /** Estimated seconds left (from `fill`); undefined until the bar is 5% full. */
  secondsLeft?: number;
}

/** One edited cell, as listed under "Changes" (old value -> new value). */
export interface PublishChange {
  item: string;
  field: string;
  from: string;
  to: string;
  /** Something to do besides publishing (e.g. a material: change it in Onshape too). */
  note?: string;
}

/** Changes listed before the rest are summed up as "+N more". */
const CHANGES_SHOWN = 50;

/** What a publish of the tree on screen will do, shown before it starts. */
export interface PublishPreview {
  /** The assembly plus each sub-assembly and distinct part. */
  items: number;
  /** Items not in the database yet. */
  newItems: number;
  /** Edited cells (written to Onshape and the database). */
  editedCells: number;
  /** Parts that will keep an STL / Parasolid. */
  stl: number;
  parasolid: number;
  /** Of those, files not exported yet (always exported). */
  newFiles: number;
  /** Saved files whose box was unticked: deleted from Drive. */
  filesToDelete: number;
}

/**
 * Something the user should know before publishing (catalog numbers shared
 * in the tree or already used in the database). "combine": Publish will
 * combine items into one part; "warning": published as it is unless fixed
 * first; "note": for information only (no confirmation needed).
 */
export interface PublishCheck {
  kind: "combine" | "warning" | "note";
  text: string;
}

interface PublishBomModalProps {
  /** Shown above the buttons; any "combine" or "warning" needs a tick before Publish. */
  checks?: PublishCheck[];
  /** Made items without a catalog number (distinct): Publish waits until there are none. */
  missingCatalogNumbers?: number;
  /** "Show them": closes the dialog and shows only those items. */
  onShowMissingCatalogNumbers?: () => void;
  /** Still checking the database: shown as a note; Publish isn't held up by it. */
  checking?: boolean;
  progress?: PublishProgress | null;
  /** Summary shown above the buttons until the publish starts. */
  preview?: PublishPreview | null;
  open: boolean;
  /** "update" when the assembly is already in the database. */
  mode?: "publish" | "update";
  /** Read once when the modal mounts; mount it only while open so it picks up fresh values. */
  initialValues?: Partial<PublishBomFormValues>;
  onCancel: () => void;
  onSubmit: (values: PublishBomFormValues) => void;
  submitting?: boolean;
  /** Why the last publish failed; shown above the buttons until the next try. */
  error?: string | null;
  /** Every edited cell, listed under a collapsible "Changes (N)". */
  changes?: PublishChange[];
  /** Parts' shapes are still being read (for their Revision lines). */
  checkingShapes?: boolean;
  /** Why Publish can't run right now (e.g. a saved copy); shown, and Publish is disabled. */
  blockedReason?: string | null;
  /** Something running before Publish can go on (e.g. checking Onshape for changes); shown, Publish waits. */
  preparing?: string | null;
  /** While publishing: "upload" (nothing saved yet, can be stopped) or "save" (can't be stopped). */
  phase?: "upload" | "save" | null;
  /** "■ Stop publishing" (only while uploading). */
  onStop?: () => void;
  /**
   * "Publish ready parts": only the parts with something to publish and
   * nothing to check (`held`: the others), as records; the BOM isn't saved.
   * Offered when some are held; `status` while it runs.
   */
  readyParts?: { parts: AssemblyBomRow[]; held: AssemblyBomRow[]; onPublish: () => void; status: string | null } | null;
  /** The required last step (#40): the states of the changed parts' work-order files, until saved. */
  fileStates?: { pending: PendingPartFiles[]; notice?: string | null; onSave: (choices: FileStateChoices) => Promise<void> } | null;
}

export default function PublishBomModal({
  open,
  mode = "publish",
  initialValues = {},
  onCancel,
  onSubmit,
  submitting = false,
  progress = null,
  preview = null,
  checks = [],
  missingCatalogNumbers = 0,
  onShowMissingCatalogNumbers,
  checking = false,
  error = null,
  blockedReason = null,
  preparing = null,
  phase = null,
  onStop,
  changes = [],
  checkingShapes = false,
  readyParts = null,
  fileStates = null,
}: PublishBomModalProps) {
  useReturnFocus();
  useLanguage();
  const [name, setName] = useState(initialValues.name ?? "");
  const [comments, setComments] = useState(initialValues.comments ?? "");
  const [catalogNumber, setCatalogNumber] = useState(initialValues.catalogNumber ?? "");
  const [defaultEngineer, setDefaultEngineer] = useState(initialValues.defaultEngineer ?? "");
  const [acknowledged, setAcknowledged] = useState(false);
  const isUpdate = mode === "update";

  const formRef = useRef<HTMLFormElement>(null);

  if (!open) return null;

  const needsAck = checks.some((c) => c.kind !== "note");
  const combines = checks.some((c) => c.kind === "combine");
  const canSubmit =
    !blockedReason &&
    !preparing &&
    name.trim().length > 0 &&
    catalogNumber.trim().length > 0 &&
    missingCatalogNumbers === 0 &&
    (!needsAck || acknowledged);

  /** Esc closes the dialog (not while publishing); Ctrl+Shift+Enter (the shortcut that opened it) or Ctrl+Enter publishes. */
  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape" && !submitting) {
      e.preventDefault();
      onCancel();
    } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      formRef.current?.requestSubmit();
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || submitting) return;
    onSubmit({ name: name.trim(), comments, catalogNumber: catalogNumber.trim(), defaultEngineer });
  };

  return createPortal(
    <div className="publish-modal-overlay" onClick={submitting ? undefined : onCancel}>
      {/* aria-modal: the table behind ignores keys meanwhile (shared Table). */}
      <div className="publish-modal" role="dialog" aria-modal="true" aria-label={t("publishBom")} onClick={(e) => e.stopPropagation()} onKeyDown={handleKeyDown}>
        <div className="publish-modal-header">
          <h2>{t("publishBom")}</h2>
          <p>
            {isUpdate
              ? t("pbLeadUpdate")
              : t("pbLeadNew")}
          </p>
        </div>

        <form ref={formRef} onSubmit={handleSubmit} className="publish-modal-form">
          <label className="publish-field">
            <span>{t("colName")}</span>
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("pbNamePlaceholder")}
              disabled={submitting}
            />
          </label>

          <label className="publish-field">
            <span>{t("pbCatalogNumber")}</span>
            <input
              value={catalogNumber}
              onChange={(e) => setCatalogNumber(e.target.value)}
              placeholder={t("pbCatalogPlaceholder")}
              disabled={submitting}
            />
            {!catalogNumber.trim() && <small className="publish-field-required">{t("pbCatalogRequired")}</small>}
          </label>

          <label className="publish-field">
            <span>{t("colComments")}</span>
            <textarea
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              placeholder={t("pbCommentsPlaceholder")}
              rows={2}
              disabled={submitting}
            />
          </label>

          <label className="publish-field">
            <span>{t("pbDefaultEngineer")}</span>
            <input
              value={defaultEngineer}
              onChange={(e) => setDefaultEngineer(e.target.value)}
              placeholder={t("pbEngineerPlaceholder")}
              disabled={submitting}
            />
          </label>

          {!submitting && checkingShapes && (
            <p className="publish-progress text-xs opacity-80" role="status">
              {t("pbCheckingShapes")}
            </p>
          )}
          {!submitting && changes.length > 0 && (
            <details className="publish-progress publish-changes">
              <summary className="cursor-pointer">
                <strong>{t("pbChanges", { n: changes.length })}</strong>
                {t("pbChangesTail")}
              </summary>
              <ul className="mt-1 space-y-0.5 max-h-48 overflow-y-auto">
                {changes.slice(0, CHANGES_SHOWN).map((c, i) => (
                  <li key={i} className="break-words">
                    <bdi className="font-semibold">{c.item}</bdi> · {c.field}:{" "}
                    <bdi className="line-through opacity-70">{c.from}</bdi> {t("pbArrow")} <bdi>{c.to}</bdi>
                    {c.note && <div className="publish-change-note">⚠ {c.note}</div>}
                  </li>
                ))}
                {changes.length > CHANGES_SHOWN && <li className="opacity-70">{t("pbMore", { n: changes.length - CHANGES_SHOWN })}</li>}
              </ul>
            </details>
          )}

          {!submitting && preview && (
            <div className="publish-progress publish-preview" aria-label={t("pbPreviewLabel")}>
              <div>
                <strong>{preview.items}</strong> {t(preview.items === 1 ? "pbItem" : "pbItems")}
                {preview.newItems > 0 && t("pbNewItems", { n: preview.newItems })}
                {" · "}
                <strong>{preview.editedCells}</strong> {t(preview.editedCells === 1 ? "pbEditedCell" : "pbEditedCells")}
              </div>
              <div>
                {t("pbFiles", { stl: preview.stl, parasolid: preview.parasolid })}
                {preview.newFiles > 0 && t("pbNotExported", { n: preview.newFiles })}
              </div>
              {preview.filesToDelete > 0 && (
                <div className="publish-progress-failed">
                  {counted(t, preview.filesToDelete, "pbDeleteOne", "pbDeleteMany")}
                </div>
              )}
              <div className="publish-preview-note">{t("pbPreviewNote")}</div>
            </div>
          )}

          {!submitting && (checking || checks.length > 0 || missingCatalogNumbers > 0) && (
            <div className="publish-checks" aria-label={t("pbChecksLabel")}>
              <div className="publish-checks-title">{t("pbChecksTitle")}</div>
              <ul>
                {missingCatalogNumbers > 0 && (
                  <li className="publish-check publish-check-missing">
                    {missingCatalogNumbers === 1
                      ? t("pbMissingOne")
                      : t("pbMissingMany", { n: missingCatalogNumbers })}{" "}
                    {onShowMissingCatalogNumbers && (
                      <button type="button" className="publish-check-link" onClick={onShowMissingCatalogNumbers}>
                        {t("pbShowThem")}
                      </button>
                    )}
                  </li>
                )}
                {checks.map((c, i) => (
                  <li key={i} className={`publish-check publish-check-${c.kind}`}>{c.text}</li>
                ))}
                {checking && <li className="publish-check publish-check-note">{t("pbCheckingDb")}</li>}
              </ul>
              {needsAck && (
                <label className="publish-checks-ack">
                  <input type="checkbox" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} />
                  {combines ? t("pbAckCombine") : t("pbAckAnyway")}
                </label>
              )}
            </div>
          )}

          {submitting && phase && (
            <div className="publish-stop-row">
              <span className="text-xs opacity-80">
                {phase === "upload" ? t("pbUploading") : t("pbSavingDb")}
              </span>
              {phase === "upload" ? (
                <button type="button" className="publish-btn-secondary publish-stop-btn" onClick={onStop}>
                  {t("pbStop")}
                </button>
              ) : (
                <span className="text-xs font-semibold">{t("pbCantStop")}</span>
              )}
            </div>
          )}

          {submitting && fileStates && <FileStatesStep pending={fileStates.pending} notice={fileStates.notice ?? null} onSave={fileStates.onSave} />}

          {submitting && progress && !fileStates && (
            <div className="publish-progress" role="status" aria-live="polite">
              <div className="publish-progress-row">
                <span>
                  {progress.done < progress.total
                    ? t("pbProgress", { done: progress.done, total: progress.total }) +
                      (progress.active.length > 1 ? t("pbAtOnce", { n: progress.active.length }) : "") +
                      timeLeftSuffix(progress.secondsLeft)
                    : t("pbAllDone", { n: progress.total })}
                </span>
                {progress.failed > 0 && (
                  <span className="publish-progress-failed">
                    {counted(t, progress.failed, "pbProblemOne", "pbProblemMany")}
                  </span>
                )}
              </div>
              <ProgressBar
                done={progress.done}
                total={progress.total}
                fraction={progress.fill}
                trackClassName="publish-progress-track"
                barClassName="publish-progress-bar"
              />
              {progress.active.map((item, i) => (
                <div key={i} className="publish-progress-step">
                  <bdi>{item.name}</bdi>: {item.step}
                </div>
              ))}
            </div>
          )}

          {!submitting && preparing && (
            <div className="publish-progress" role="status">
              {/* One row: the box stacks its children, so the icon must not be one of them on its own. */}
              <span className="flex items-center gap-2">
                <LoaderCircle size={14} className="animate-spin shrink-0" aria-hidden="true" />
                <span>{preparing}</span>
              </span>
            </div>
          )}

          {!submitting && blockedReason && (
            <div className="publish-progress publish-progress-failed" role="alert">
              {blockedReason}
            </div>
          )}

          {readyParts && !submitting && (
            <details className="publish-ready-parts">
              <summary>
                {counted(t, readyParts.parts.length, "pbReadySummaryOne", "pbReadySummaryMany")}
              </summary>
              <p>
                {t("pbReadyText")}
              </p>
              <ul>
                {readyParts.parts.map((p) => (
                  <li key={p.id}>
                    <bdi>{p.name}</bdi> <bdi className="publish-ready-number">{p.catalogNumber}</bdi>
                  </li>
                ))}
              </ul>
              <p>
                {t("pbLeftAsIs", { n: readyParts.held.length, names: readyParts.held.map((p) => p.name).join(", ") })}
              </p>
            </details>
          )}
          {readyParts?.status && (
            <div className="publish-progress" role="status" aria-live="polite">
              {t("pbPublishingReady", { status: readyParts.status })}
            </div>
          )}
          {!submitting && error && (
            <div className="publish-progress publish-progress-failed" role="alert">
              <ErrorLines text={error} icon />
            </div>
          )}

          <div className="publish-modal-actions">
            <button type="button" className="publish-btn-secondary" onClick={onCancel} disabled={submitting} title={t("closeEsc")}>
              {tCommon("cancel")}
            </button>
            {readyParts && (
              <button
                type="button"
                className="publish-btn-secondary"
                onClick={readyParts.onPublish}
                disabled={submitting || !!blockedReason || !!preparing}
                title={t("pbReadyButtonTitle")}
              >
                {t("pbReadyButton", { n: readyParts.parts.length })}
              </button>
            )}
            <button type="submit" className="publish-btn-primary" disabled={!canSubmit || submitting} title={t("pbPublishTitle", { key: SHORTCUTS.publish })}>
              {submitting ? t("publishing") : combines ? t("pbCombinePublish") : t("pbPublish")}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
