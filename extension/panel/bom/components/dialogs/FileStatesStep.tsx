import { useState } from "react";
import { useLanguage } from "../../../i18n/language";
import { counted } from "../../../i18n/texts";
import { tWoFiles as t } from "../../../i18n/texts/woFiles";
import { applyToAll, choicesToSend, FILE_STATES, partsLeft, type FileState, type FileStateChoices, type PendingPartFiles } from "../../publish/woFiles";

const LABEL: Record<FileState, "stateUpToDate" | "stateOld" | "stateObsolete"> = {
  upToDate: "stateUpToDate",
  old: "stateOld",
  obsolete: "stateObsolete",
};
const TITLE: Record<FileState, "stateUpToDateTitle" | "stateOldTitle" | "stateObsoleteTitle"> = {
  upToDate: "stateUpToDateTitle",
  old: "stateOldTitle",
  obsolete: "stateObsoleteTitle",
};

/**
 * The required step at the end of Publish BOM (#40, the user's rule: no
 * automatic file states): one row per changed part with work-order files,
 * three choices each, and "Apply to all". The publish finishes only once
 * every part has an answer and the answers are saved (`onSave` throws if
 * they weren't: the step stays, with the error, to try again). It can't be
 * closed or skipped.
 */
export default function FileStatesStep({ pending, onSave }: { pending: PendingPartFiles[]; onSave: (choices: FileStateChoices) => Promise<void> }) {
  useLanguage();
  const [choices, setChoices] = useState<FileStateChoices>({});
  const [all, setAll] = useState<FileState>("upToDate");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const left = partsLeft(pending, choices);

  const save = async () => {
    if (left.length > 0 || saving) return;
    setSaving(true);
    setError(null);
    try {
      await onSave(choicesToSend(pending, choices));
    } catch (err) {
      setError(t("statesFailed", { error: String((err as Error)?.message || err) }));
      setSaving(false);
    }
  };

  return (
    <div className="publish-progress file-states" role="group" aria-label={t("statesTitle")}>
      <strong>{t("statesTitle")}</strong>
      <p className="text-xs opacity-80 mt-1">{t("statesLead")}</p>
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
          <li key={p.partId} className="file-states-row">
            <div>
              <bdi className="font-semibold">{p.catalogNumber ? `${p.catalogNumber} (${p.name})` : p.name}</bdi>
              <div className="text-xs opacity-70">
                <bdi>{counted(t, p.files.length, "filesOne", "filesMany", { names: p.files.join(", ") })}</bdi>
              </div>
            </div>
            <div className="file-states-choices" role="radiogroup" aria-label={p.name}>
              {FILE_STATES.map((s) => (
                <label key={s} title={t(TITLE[s])} className={`file-state file-state-${s}`}>
                  <input
                    type="radio"
                    name={`file-state-${p.partId}`}
                    checked={choices[p.partId] === s}
                    disabled={saving}
                    onChange={() => setChoices((c) => ({ ...c, [p.partId]: s }))}
                  />{" "}
                  {t(LABEL[s])}
                </label>
              ))}
            </div>
          </li>
        ))}
      </ul>
      {left.length > 0 && <p className="text-xs mt-2">{counted(t, left.length, "leftOne", "leftMany")}</p>}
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
