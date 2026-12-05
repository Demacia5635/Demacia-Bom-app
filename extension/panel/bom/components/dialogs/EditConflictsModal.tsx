import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { EditConflict } from "../../rows/mergeEdits";
import { describeFieldValue, FIELD_LABELS } from "../../rows/rowRules";

/**
 * After Refresh BOM kept the user's edits (mergeEdits.ts): the ones that
 * clash with Onshape. For a cell Onshape changed too, "Keep mine" (already
 * applied, the default) or "Take Onshape's"; an item that's no longer in the
 * assembly is just listed (its edit can't be kept). Styled like the Publish
 * dialog; Escape or Done closes it with the choices made.
 */
export default function EditConflictsModal({
  conflicts,
  beforePublish = false,
  onDone,
}: {
  conflicts: EditConflict[];
  /** Publish BOM read Onshape again first: Done goes on to the Publish dialog. */
  beforePublish?: boolean;
  /** The conflicts the user chose to take Onshape's value for. */
  onDone: (takeOnshape: EditConflict[]) => void;
}) {
  const [onshapeChosen, setOnshapeChosen] = useState<Set<number>>(() => new Set());
  const done = () => onDone(conflicts.filter((_, i) => onshapeChosen.has(i)));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") done();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const choose = (i: number, onshape: boolean) =>
    setOnshapeChosen((s) => {
      const next = new Set(s);
      if (onshape) next.add(i);
      else next.delete(i);
      return next;
    });

  const changed = conflicts.map((c, i) => ({ c, i })).filter(({ c }) => c.kind === "changed");
  /** "Apply to all": every clash the same way. */
  const chooseAll = (onshape: boolean) => setOnshapeChosen(onshape ? new Set(changed.map(({ i }) => i)) : new Set());
  const gone = conflicts.filter((c) => c.kind === "gone");

  return createPortal(
    <div className="publish-modal-overlay">
      <div className="publish-modal" role="alertdialog" aria-modal="true" aria-label="Edits that clash with Onshape">
        <div className="publish-modal-header">
          <h2>{beforePublish ? "Names and materials that differ from Onshape" : "Kept your edits. Some clash with Onshape"}</h2>
          <p>
            {beforePublish
              ? "Before publishing, the BOM was read from Onshape again. These names and materials differ from Onshape's; choose which to publish:"
              : "Refresh BOM put your unpublished edits back on the fresh data. Check these:"}
          </p>
        </div>
        {changed.length > 0 && (
          <div className="publish-progress">
            <strong>{beforePublish ? `Differs from Onshape (${changed.length})` : `Onshape changed the same cell (${changed.length})`}</strong>
            {changed.length > 1 && (
              <div className="mt-1 flex flex-wrap gap-2" role="group" aria-label="Apply to all">
                <button type="button" className="bom-toolbar-btn" onClick={() => chooseAll(false)}>
                  Keep mine for all
                </button>
                <button type="button" className="bom-toolbar-btn" onClick={() => chooseAll(true)}>
                  Take Onshape&apos;s for all
                </button>
              </div>
            )}
            <ul className="mt-1 space-y-2 max-h-64 overflow-y-auto">
              {changed.map(({ c, i }) => (
                <li key={i} className="break-words">
                  <div>
                    <span className="font-semibold">{c.item}</span> · {FIELD_LABELS[c.field] ?? c.field}
                  </div>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="radio" name={`conflict-${i}`} checked={!onshapeChosen.has(i)} onChange={() => choose(i, false)} />
                    Keep mine: {describeFieldValue(c.field, c.mine)}
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="radio" name={`conflict-${i}`} checked={onshapeChosen.has(i)} onChange={() => choose(i, true)} />
                    Take Onshape&apos;s: {describeFieldValue(c.field, c.onshape)}
                  </label>
                </li>
              ))}
            </ul>
          </div>
        )}
        {gone.length > 0 && (
          <div className="publish-progress">
            <strong>No longer in the assembly ({gone.length})</strong>: these edits couldn&apos;t be kept.
            <ul className="mt-1 space-y-0.5 max-h-40 overflow-y-auto">
              {gone.map((c, i) => (
                <li key={i} className="break-words">
                  <span className="font-semibold">{c.item}</span> · {FIELD_LABELS[c.field] ?? c.field}: {describeFieldValue(c.field, c.mine)}
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="publish-modal-actions">
          <button type="button" className="publish-btn-primary" onClick={done} autoFocus>
            {beforePublish ? "Continue to Publish" : "Done"}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
