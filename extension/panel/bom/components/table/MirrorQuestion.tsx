import type { ReactNode } from "react";
import { Redo2, Undo2 } from "lucide-react";
import { quoted, quotedList } from "../../rows/sameParts";
import type { MirrorCandidate } from "../../rows/mirrorCopies";
import { useLanguage } from "../../../i18n/language";
import { tBomUi as t } from "../../../i18n/texts/bomComponents";

/**
 * Above the BOM table: one question at a time about a mirrored copy of a
 * bought part or kit (rows/mirrorCopies.ts), kits first. Yes / No are saved
 * for everyone in this top assembly; Later closes it until the next load.
 * Undo / Skip (shaped like the table's Undo / Redo): take back the last answer
 * and ask it again; go to the next question and ask this one after the others.
 * `saved`: an answer was just saved (its note is shown, with or without a
 * next question). `answers`: the list of answers (MirrorAnswersList), at the bottom.
 */
export default function MirrorQuestion({
  questions,
  total,
  saved,
  busy,
  canUndo,
  onAnswer,
  onLater,
  onUndo,
  onSkip,
  answers,
}: {
  /** The open questions, in order: the first is shown. */
  questions: MirrorCandidate[];
  /** Questions in this load (answered, open and put off), for "1 of 7". */
  total: number;
  saved: boolean;
  /** An answer is being saved: the buttons wait. */
  busy: boolean;
  /** There's an answer to take back. */
  canUndo: boolean;
  onAnswer: (question: MirrorCandidate, same: boolean) => void;
  onLater: (question: MirrorCandidate) => void;
  onUndo: () => void;
  onSkip: (question: MirrorCandidate) => void;
  answers?: ReactNode;
}) {
  useLanguage();
  const q = questions[0];
  const undo = (
    <button type="button" className="bom-toolbar-btn" onClick={onUndo} disabled={busy || !canUndo} title={t("mirrorUndoLast")} aria-label={t("mirrorUndoLast")}>
      <Undo2 size={14} aria-hidden="true" />
    </button>
  );
  if (!q) {
    return saved || answers ? (
      <div className="same-number-notice mirror-question mb-2" role="status" data-trail="off">
        {saved && (
          <div className="mirror-question-buttons mirror-question-saved">
            {undo}
            <span>{t("mirrorSaved")}</span>
          </div>
        )}
        {answers}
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
        {undo}
        <button
          type="button"
          className="bom-toolbar-btn"
          onClick={() => onSkip(q)}
          disabled={busy || questions.length < 2}
          title={t("mirrorSkip")}
          aria-label={t("mirrorSkip")}
        >
          <Redo2 size={14} aria-hidden="true" />
        </button>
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
      {saved && <div className="mirror-question-note">{t("mirrorSaved")}</div>}
      {answers}
    </div>
  );
}
