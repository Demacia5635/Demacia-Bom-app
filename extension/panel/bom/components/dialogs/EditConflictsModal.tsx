import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { EditConflict } from "../../rows/mergeEdits";
import { describeFieldValue, FIELD_LABELS } from "../../rows/rowRules";
import { useLanguage } from "../../../i18n/language";
import { tBomUi as t } from "../../../i18n/texts/bomComponents";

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
  useLanguage();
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
      <div className="publish-modal" role="alertdialog" aria-modal="true" aria-label={t("ecLabel")}>
        <div className="publish-modal-header">
          <h2>{beforePublish ? t("ecTitleBefore") : t("ecTitle")}</h2>
          <p>
            {beforePublish
              ? t("ecLeadBefore")
              : t("ecLead")}
          </p>
        </div>
        {changed.length > 0 && (
          <div className="publish-progress">
            <strong>{beforePublish ? t("ecDiffers", { n: changed.length }) : t("ecSameCell", { n: changed.length })}</strong>
            {changed.length > 1 && (
              <div className="mt-1 flex flex-wrap gap-2" role="group" aria-label={t("ecApplyAll")}>
                <button type="button" className="bom-toolbar-btn" onClick={() => chooseAll(false)}>
                  {t("ecKeepAll")}
                </button>
                <button type="button" className="bom-toolbar-btn" onClick={() => chooseAll(true)}>
                  {t("ecTakeAll")}
                </button>
              </div>
            )}
            <ul className="mt-1 space-y-2 max-h-64 overflow-y-auto">
              {changed.map(({ c, i }) => (
                <li key={i} className="break-words">
                  <div>
                    <bdi className="font-semibold">{c.item}</bdi> · {FIELD_LABELS[c.field] ?? c.field}
                  </div>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="radio" name={`conflict-${i}`} checked={!onshapeChosen.has(i)} onChange={() => choose(i, false)} />
                    {t("ecKeep", { value: describeFieldValue(c.field, c.mine) })}
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="radio" name={`conflict-${i}`} checked={onshapeChosen.has(i)} onChange={() => choose(i, true)} />
                    {t("ecTake", { value: describeFieldValue(c.field, c.onshape) })}
                  </label>
                </li>
              ))}
            </ul>
          </div>
        )}
        {gone.length > 0 && (
          <div className="publish-progress">
            <strong>{t("ecGone", { n: gone.length })}</strong>
            {t("ecGoneTail")}
            <ul className="mt-1 space-y-0.5 max-h-40 overflow-y-auto">
              {gone.map((c, i) => (
                <li key={i} className="break-words">
                  <bdi className="font-semibold">{c.item}</bdi> · {FIELD_LABELS[c.field] ?? c.field}: <bdi>{describeFieldValue(c.field, c.mine)}</bdi>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="publish-modal-actions">
          <button type="button" className="publish-btn-primary" onClick={done} autoFocus>
            {beforePublish ? t("ecContinue") : t("ecDone")}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
