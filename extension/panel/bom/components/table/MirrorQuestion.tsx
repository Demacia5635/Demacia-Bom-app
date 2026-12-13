import type { ReactNode } from "react";
import { Redo2, Undo2 } from "lucide-react";
import { quoted } from "../../rows/sameParts";
import type { MirrorCandidate } from "../../rows/mirrorCopies";
import { mirrorListText, mirrorQuestionTexts, type MirrorPlace } from "../../rows/mirrorLabels";
import type AssemblyBomRow from "../../models/assemblyBomRow";
import { useLanguage } from "../../../i18n/language";
import { tBomUi as t } from "../../../i18n/texts/bomComponents";

/** Where the two sides go in the question's text (replaced by their clickable names). */
const MIRRORED = "";
const ORIGINAL = "";

/**
 * Above the BOM table: one question at a time about a mirrored copy of a
 * bought part or kit (rows/mirrorCopies.ts), kits first. Yes / No are saved
 * for everyone in this top assembly; Later closes it until the next load.
 * Undo / Skip (shaped like the table's Undo / Redo): take back the last answer
 * and ask it again; go to the next question and ask this one after the others.
 * `saved`: an answer was just saved (its note is shown, with or without a
 * next question). `answers`: the list of answers (MirrorAnswersList), at the bottom.
 * Each side is named by its catalog number and name (rows/mirrorLabels.ts),
 * with where it is when the names are the same or close; clicking a side
 * shows its rows in the BOM (`onShow`; the user's request, 2026-12-13).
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
  placeOf,
  onShow,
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
  /** Where a row is (its row number and assembly), for same or close names. */
  placeOf?: (row: AssemblyBomRow) => MirrorPlace;
  /** Shows these rows in the BOM (a click on a side's name). */
  onShow?: (rows: AssemblyBomRow[]) => void;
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
  const kit = quoted(q.original.name);
  const sides = mirrorQuestionTexts(q, placeOf);
  const side = (text: string, rows: AssemblyBomRow[], role: "copy" | "original", key: number) =>
    onShow ? (
      <button key={key} type="button" className={`mirror-item-link mirror-item-${role}`} title={t("mirrorShowItem")} onClick={() => onShow(rows)}>
        {text}
      </button>
    ) : (
      <span key={key}>{text}</span>
    );
  const question =
    q.kind === "kit"
      ? t(q.mirrored[0]?.isAssembly ? "mirrorKitQuestionOne" : "mirrorKitQuestion", { parts: MIRRORED, kit: ORIGINAL, kitName: kit })
      : t("mirrorPartQuestion", { mirrored: MIRRORED, original: ORIGINAL });
  return (
    <div className="same-number-notice mirror-question mb-2" role="status" data-trail="off">
      <div className="same-number-notice-title">{t("mirrorTitle", { i: total - questions.length + 1, n: total })}</div>
      <div>
        <strong>
          {question
            .split(new RegExp(`(${MIRRORED}|${ORIGINAL})`))
            .map((piece, i) =>
              piece === MIRRORED
                ? side(mirrorListText(sides.mirrored), q.mirrored, "copy", i)
                : piece === ORIGINAL
                  ? side(sides.original, [q.original], "original", i)
                  : piece
            )}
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
