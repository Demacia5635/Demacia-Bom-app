
import { LoaderCircle } from "lucide-react";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import ProgressBar from "../header/ProgressBar";
import { timeLeftSuffix } from "../../publish/publishTree";
import { SHORTCUTS } from "../../hooks/shortcuts";
import { useReturnFocus } from "../../hooks/useReturnFocus";
import type AssemblyBomRow from "../../models/assemblyBomRow";
import ErrorLines from "../../../errors/ErrorLines";

export interface PublishBomFormValues {
  name: string;
  description: string;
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
}: PublishBomModalProps) {
  useReturnFocus();
  const [name, setName] = useState(initialValues.name ?? "");
  const [description, setDescription] = useState(initialValues.description ?? "");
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
    onSubmit({ name: name.trim(), description, comments, catalogNumber: catalogNumber.trim(), defaultEngineer });
  };

  return createPortal(
    <div className="publish-modal-overlay" onClick={submitting ? undefined : onCancel}>
      {/* aria-modal: the table behind ignores keys meanwhile (shared Table). */}
      <div className="publish-modal" role="dialog" aria-modal="true" aria-label="Publish BOM" onClick={(e) => e.stopPropagation()} onKeyDown={handleKeyDown}>
        <div className="publish-modal-header">
          <h2>Publish BOM</h2>
          <p>
            {isUpdate
              ? "Saves the assembly and everything in it as shown, replacing the saved data. Thumbnails, STL and Parasolid files are exported again and the old copies are deleted from Drive. Edited cells are also written to Onshape."
              : "Saves the assembly and everything in it to the database, with thumbnails, STL and Parasolid files. Edited cells are also written to Onshape."}
          </p>
        </div>

        <form ref={formRef} onSubmit={handleSubmit} className="publish-modal-form">
          <label className="publish-field">
            <span>Name</span>
            <input
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Assembly name"
              disabled={submitting}
            />
          </label>

          <label className="publish-field">
            <span>Catalog number</span>
            <input
              value={catalogNumber}
              onChange={(e) => setCatalogNumber(e.target.value)}
              placeholder="e.g. 1234-A"
              disabled={submitting}
            />
            {!catalogNumber.trim() && <small className="publish-field-required">Required: the assembly needs a catalog number to publish.</small>}
          </label>

          <label className="publish-field">
            <span>Description</span>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What is this assembly?"
              rows={3}
              disabled={submitting}
            />
          </label>

          <label className="publish-field">
            <span>Comments</span>
            <textarea
              value={comments}
              onChange={(e) => setComments(e.target.value)}
              placeholder="Anything worth noting"
              rows={2}
              disabled={submitting}
            />
          </label>

          <label className="publish-field">
            <span>Default engineer</span>
            <input
              value={defaultEngineer}
              onChange={(e) => setDefaultEngineer(e.target.value)}
              placeholder="For new items without one; saved items keep theirs"
              disabled={submitting}
            />
          </label>

          {!submitting && checkingShapes && (
            <p className="publish-progress text-xs opacity-80" role="status">
              Checking parts&apos; shapes for revision changes…
            </p>
          )}
          {!submitting && changes.length > 0 && (
            <details className="publish-progress publish-changes">
              <summary className="cursor-pointer">
                <strong>Changes ({changes.length})</strong>: what Publish will write, old value → new value
              </summary>
              <ul className="mt-1 space-y-0.5 max-h-48 overflow-y-auto">
                {changes.slice(0, CHANGES_SHOWN).map((c, i) => (
                  <li key={i} className="break-words">
                    <span className="font-semibold">{c.item}</span> · {c.field}:{" "}
                    <span className="line-through opacity-70">{c.from}</span> → {c.to}
                    {c.note && <div className="publish-change-note">⚠ {c.note}</div>}
                  </li>
                ))}
                {changes.length > CHANGES_SHOWN && <li className="opacity-70">+{changes.length - CHANGES_SHOWN} more</li>}
              </ul>
            </details>
          )}

          {!submitting && preview && (
            <div className="publish-progress publish-preview" aria-label="What this publish will do">
              <div>
                <strong>{preview.items}</strong> item{preview.items === 1 ? "" : "s"}
                {preview.newItems > 0 && <> ({preview.newItems} new)</>}
                {" · "}
                <strong>{preview.editedCells}</strong> edited cell{preview.editedCells === 1 ? "" : "s"}
              </div>
              <div>
                Files: {preview.stl} STL, {preview.parasolid} Parasolid, plus thumbnails
                {preview.newFiles > 0 && <> - {preview.newFiles} not exported yet</>}
              </div>
              {preview.filesToDelete > 0 && (
                <div className="publish-progress-failed">
                  {preview.filesToDelete} unticked file{preview.filesToDelete === 1 ? "" : "s"} will be deleted from Drive
                </div>
              )}
              <div className="publish-preview-note">Files of models that haven't changed since the last publish are kept, not exported again.</div>
            </div>
          )}

          {!submitting && (checking || checks.length > 0 || missingCatalogNumbers > 0) && (
            <div className="publish-checks" aria-label="Catalog numbers to check before publishing">
              <div className="publish-checks-title">Catalog numbers</div>
              <ul>
                {missingCatalogNumbers > 0 && (
                  <li className="publish-check publish-check-missing">
                    {missingCatalogNumbers === 1
                      ? "1 item has no catalog number. Fill it in to publish."
                      : `${missingCatalogNumbers} items have no catalog number. Fill them in to publish.`}{" "}
                    {onShowMissingCatalogNumbers && (
                      <button type="button" className="publish-check-link" onClick={onShowMissingCatalogNumbers}>
                        Show them
                      </button>
                    )}
                  </li>
                )}
                {checks.map((c, i) => (
                  <li key={i} className={`publish-check publish-check-${c.kind}`}>{c.text}</li>
                ))}
                {checking && <li className="publish-check publish-check-note">Checking which catalog numbers are already used in the database...</li>}
              </ul>
              {needsAck && (
                <label className="publish-checks-ack">
                  <input type="checkbox" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} />
                  {combines ? "Combine these and publish" : "I understand, publish anyway"}
                </label>
              )}
            </div>
          )}

          {submitting && phase && (
            <div className="publish-stop-row">
              <span className="text-xs opacity-80">
                {phase === "upload" ? "Uploading the files. Nothing is saved yet." : "Saving to the database…"}
              </span>
              {phase === "upload" ? (
                <button type="button" className="publish-btn-secondary publish-stop-btn" onClick={onStop}>
                  ■ Stop publishing
                </button>
              ) : (
                <span className="text-xs font-semibold">Saving… can&apos;t stop now</span>
              )}
            </div>
          )}

          {submitting && progress && (
            <div className="publish-progress" role="status" aria-live="polite">
              <div className="publish-progress-row">
                <span>
                  {progress.done < progress.total
                    ? `${progress.done} of ${progress.total} done${progress.active.length > 1 ? ` - ${progress.active.length} at once` : ""}` +
                      timeLeftSuffix(progress.secondsLeft)
                    : `All ${progress.total} items done`}
                </span>
                {progress.failed > 0 && (
                  <span className="publish-progress-failed">
                    {progress.failed} problem{progress.failed === 1 ? "" : "s"}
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
                  {item.name}: {item.step}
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
                Publish ready parts: {readyParts.parts.length} part{readyParts.parts.length === 1 ? "" : "s"} with nothing to check
              </summary>
              <p>
                Saves only these parts' records, each as its own Publish would. The BOM itself (its lines, quantities and assemblies) isn't saved:
                use Publish for that. Every BOM that already uses them shows their new values.
              </p>
              <ul>
                {readyParts.parts.map((p) => (
                  <li key={p.id}>
                    {p.name} <span className="publish-ready-number">{p.catalogNumber}</span>
                  </li>
                ))}
              </ul>
              <p>
                Left as they are ({readyParts.held.length}): {readyParts.held.map((p) => p.name).join(", ")}.
              </p>
            </details>
          )}
          {readyParts?.status && (
            <div className="publish-progress" role="status" aria-live="polite">
              Publishing ready parts: {readyParts.status}
            </div>
          )}
          {!submitting && error && (
            <div className="publish-progress publish-progress-failed" role="alert">
              <ErrorLines text={error} icon />
            </div>
          )}

          <div className="publish-modal-actions">
            <button type="button" className="publish-btn-secondary" onClick={onCancel} disabled={submitting} title="Close (Esc)">
              Cancel
            </button>
            {readyParts && (
              <button
                type="button"
                className="publish-btn-secondary"
                onClick={readyParts.onPublish}
                disabled={submitting || !!blockedReason || !!preparing}
                title="Save only the parts with nothing to check, as records; the BOM itself isn't saved"
              >
                Publish ready parts ({readyParts.parts.length})
              </button>
            )}
            <button type="submit" className="publish-btn-primary" disabled={!canSubmit || submitting} title={`Publish (${SHORTCUTS.publish})`}>
              {submitting ? "Publishing..." : combines ? "Combine and publish" : "Publish"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
