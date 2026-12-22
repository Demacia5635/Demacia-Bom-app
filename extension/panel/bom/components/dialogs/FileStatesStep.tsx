import { useState } from "react";
import { useLanguage } from "../../../i18n/language";
import { counted } from "../../../i18n/texts";
import { tWoFiles as t } from "../../../i18n/texts/woFiles";
import { applyToAll, choicesToSend, FILE_STATES, filesToTrash, fileText, isDrawing, onlyDrawings, partsLeft, statesFor, type FileState, type FileStateChoices, type PendingPartFiles } from "../../publish/woFiles";

const LABEL: Record<FileState, "stateUpToDate" | "stateOld" | "stateObsolete"> = {
  current: "stateUpToDate",
  old: "stateOld",
  obsolete: "stateObsolete",
};
const TITLE: Record<FileState, "stateUpToDateTitle" | "stateOldTitle" | "stateObsoleteTitle"> = {
  current: "stateUpToDateTitle",
  old: "stateOldTitle",
  obsolete: "stateObsoleteTitle",
};

/**
 * The required step at the end of Publish BOM (#40, the user's rule: no
 * automatic file states): one row per changed part with work-order files,
 * three choices each (two for a part with only drawings: drawings can't be
 * Obsolete), and "Apply to all". The publish finishes only once
 * every part has an answer and the answers are saved (`onSave` throws if
 * they weren't: the step stays, with the error, to try again). When the
 * server had nothing pending for some part, the parent passes the list read
 * again and a `notice`; the answers given so far stay. It can't be closed or
 * skipped.
 */
export default function FileStatesStep({
  pending,
  notice,
  onSave,
}: {
  pending: PendingPartFiles[];
  notice: string | null;
  onSave: (choices: FileStateChoices) => Promise<void>;
}) {
  useLanguage();
  const [choices, setChoices] = useState<FileStateChoices>({});
  const [all, setAll] = useState<FileState>("current");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const left = partsLeft(pending, choices);
  const trashed = filesToTrash(pending, choices);

  const save = async () => {
    if (left.length > 0 || saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSave(choicesToSend(pending, choices));
    } catch (err) {
      setError(t("statesFailed", { error: String((err as Error)?.message || err) }));
    }
    setSaving(false); // saved: the step closes; or the list was read again
  };

  return (
    <div className="publish-progress file-states" role="group" aria-label={t("statesTitle")}>
      <strong>{t("statesTitle")}</strong>
      <p className="text-xs opacity-80 mt-1">{t("statesLead")}</p>
      {notice && (
        <p className="file-states-notice text-xs mt-2" role="status">
          {notice}
        </p>
      )}
      <div className="file-states-all mt-2">
        <select value={all} onChange={(e) => setAll(e.target.value as FileState)} disabled={saving} aria-label={t("applyToAll")}>
          {FILE_STATES.map((s) => (
            <option key={s} value={s}>
              {t(LABEL[s])}
            </option>
          ))}
        </select>
        <button type="button" className="bom-toolbar-btn" disabled={saving} title={t("applyToAllTitle")} onClick={() => setChoices(applyToAll(pending, all))}>
          {t("applyToAll")}
        </button>
      </div>
      <ul className="file-states-list mt-2">
        {pending.map((p) => (
          <li key={p.partID} className="file-states-row">
            <div>
              <bdi className="font-semibold">{p.catalogNumber ? `${p.catalogNumber} (${p.name})` : p.name}</bdi>
              <div className="text-xs opacity-70">
                <bdi>{counted(t, p.files.length, "filesOne", "filesMany", { names: p.files.map(fileText).join(", ") })}</bdi>
              </div>
              {p.files.some(isDrawing) && <div className="text-xs opacity-70">{t(onlyDrawings(p) ? "drawingsNoObsolete" : "drawingsBecomeOld")}</div>}
            </div>
            <div className="file-states-choices" role="radiogroup" aria-label={p.name}>
              {statesFor(p).map((s) => (
                <label key={s} title={t(TITLE[s])} className={`file-state file-state-${s}`}>
                  <input
                    type="radio"
                    name={`file-state-${p.partID}`}
                    checked={choices[p.partID] === s}
                    disabled={saving}
                    onChange={() => setChoices((c) => ({ ...c, [p.partID]: s }))}
                  />{" "}
                  {t(LABEL[s])}
                </label>
              ))}
            </div>
          </li>
        ))}
      </ul>
      {left.length > 0 && <p className="text-xs mt-2">{counted(t, left.length, "leftOne", "leftMany")}</p>}
      {trashed > 0 && (
        <p className="file-states-notice text-xs mt-2" role="status">
          {counted(t, trashed, "trashOne", "trashMany")}
        </p>
      )}
      {error && (
        <p className="publish-error text-xs mt-2" role="alert">
          {error}
        </p>
      )}
      <div className="mt-2">
        <button type="button" className="bom-toolbar-btn" disabled={left.length > 0 || saving} onClick={save}>
          {saving ? t("savingStates") : t("saveStates")}
        </button>
      </div>
    </div>
  );
}
