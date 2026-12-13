import { quoted, quotedList } from "../../rows/sameParts";
import type { MirrorCandidate } from "../../rows/mirrorCopies";
import { useLanguage } from "../../../i18n/language";
import { tBomUi as t } from "../../../i18n/texts/bomComponents";

/**
 * Above the BOM table: one question at a time about a mirrored copy of a
 * bought part or kit (rows/mirrorCopies.ts), kits first. Yes / No are saved
 * for everyone in this top assembly; Later closes it until the next load.
 * `saved`: an answer was just saved (its note is shown, with or without a
 * next question).
 */
export default function MirrorQuestion({
  questions,
  total,
  saved,
  busy,
  answerCount,
  onAnswer,
  onLater,
  onUndo,
}: {
  /** The open questions, in order: the first is shown. */
  questions: MirrorCandidate[];
  /** Questions in this load (answered, open and put off), for "1 of 7". */
  total: number;
  saved: boolean;
  /** An answer is being saved: the buttons wait. */
  busy: boolean;
  onAnswer: (question: MirrorCandidate, same: boolean) => void;
  onLater: (question: MirrorCandidate) => void;
  /** Answers saved for this assembly: "Undo…" lists them (MirrorAnswersList). */
  answerCount: number;
  onUndo: () => void;
}) {
  useLanguage();
  const undo = (
    <button type="button" className="mirror-question-undo" onClick={onUndo}>
      {t("mirrorUndo")}
    </button>
  );
  // Just answered: "Saved for everyone…"; otherwise how many answers there are, when there are some.
  const savedLine =
    saved && answerCount > 0 ? (
      <div className="mirror-question-note">
        {t("mirrorSaved")} {undo}
      </div>
    ) : answerCount > 0 ? (
      <div className="mirror-question-note">
        {answerCount === 1 ? t("mirrorSavedCountOne") : t("mirrorSavedCountMany", { n: answerCount })} {undo}
      </div>
    ) : saved ? (
      <div className="mirror-question-note">{t("mirrorSaved")}</div>
    ) : null;
  const q = questions[0];
  if (!q) {
    return savedLine ? (
      <div className="same-number-notice mb-2" role="status">
        {savedLine}
      </div>
    ) : null;
  }
  const names = (rows: MirrorCandidate["mirrored"]) => [...new Set(rows.map((r) => String(r.name ?? "").trim()))];
  const kit = quoted(q.original.name);
  return (
    <div className="same-number-notice mirror-question mb-2" role="status" data-trail="off">
      <div className="same-number-notice-title">{t("mirrorTitle", { i: total - questions.length + 1, n: total })}</div>
      <div>
        <strong>
          {q.kind === "kit"
            ? t(q.mirrored[0]?.isAssembly ? "mirrorKitQuestionOne" : "mirrorKitQuestion", { parts: quotedList(names(q.mirrored)), kit })
            : t("mirrorPartQuestion", { mirrored: quoted(q.mirrored[0].name), original: quoted(q.original.name) })}
        </strong>
      </div>
      <div className="mirror-question-note">{q.kind === "kit" ? t(q.mirrored[0]?.isAssembly ? "mirrorKitNoteOne" : "mirrorKitNote", { kit }) : t("mirrorPartNote")}</div>
      <div className="mirror-question-buttons">
        <button type="button" className="bom-toolbar-btn" disabled={busy} onClick={() => onAnswer(q, true)}>
          {t("mirrorYes")}
        </button>
        <button type="button" className="bom-toolbar-btn" disabled={busy} onClick={() => onAnswer(q, false)}>
          {t("mirrorNo")}
        </button>
        <button type="button" className="bom-toolbar-btn" title={t("mirrorLaterTitle")} disabled={busy} onClick={() => onLater(q)}>
          {t("mirrorLater")}
        </button>
      </div>
      {savedLine}
    </div>
  );
}
