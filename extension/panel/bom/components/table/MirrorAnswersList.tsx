import { quoted, quotedList } from "../../rows/sameParts";
import { mirrorQuestionKey, type MirrorAnswer } from "../../rows/mirrorCopies";
import { useLanguage } from "../../../i18n/language";
import { tBomUi as t } from "../../../i18n/texts/bomComponents";
import { tCommon } from "../../../i18n/texts/common";

/** The names an answer was asked with (as last seen in this assembly's tree). */
export interface MirrorAnswerNames {
  mirrored: string[];
  original: string;
}

/**
 * "Undo…" (the user's design, 2026-12-13): every answer about mirrored copies
 * in this top assembly, newest first, each with what was answered and "Take
 * back" (the question is asked again). Shown like a toast that stays up until
 * it's closed.
 */
export default function MirrorAnswersList({
  answers,
  names,
  busy,
  onTakeBack,
  onClose,
}: {
  answers: MirrorAnswer[];
  /** By mirrorQuestionKey; an answer without names is about an item no longer in the tree. */
  names: ReadonlyMap<string, MirrorAnswerNames>;
  /** A take-back is being saved: the buttons wait. */
  busy: boolean;
  onTakeBack: (answer: MirrorAnswer) => void;
  onClose: () => void;
}) {
  useLanguage();
  const newestFirst = [...answers].sort((a, b) => String(b.at ?? "").localeCompare(String(a.at ?? "")));
  const answerText = (a: MirrorAnswer) =>
    a.kind === "kit" ? t(a.same ? "mirrorSameAssembly" : "mirrorNotSameAssembly") : t(a.same ? "mirrorSamePart" : "mirrorNotSamePart");
  return (
    <div className="fixed top-2 inset-x-2 z-50 pointer-events-none">
      <div role="dialog" aria-label={t("mirrorAnswersTitle")} data-trail="off" className="mirror-answers pointer-events-auto rounded-md bg-blue-600 text-white text-xs px-3 py-2 shadow-lg">
        <div className="font-semibold mb-1">{t("mirrorAnswersTitle")}</div>
        <ul>
          {newestFirst.map((a) => {
            const key = mirrorQuestionKey({ kind: a.kind, mirroredKey: a.mirrored, originalKey: a.original });
            const n = names.get(key);
            return (
              <li key={key} className="mirror-answers-row">
                <span>
                  {n
                    ? t("mirrorAnswerLine", { mirrored: quotedList(n.mirrored), original: quoted(n.original), answer: answerText(a) })
                    : `${t("mirrorItemGone")}: ${answerText(a)}`}
                </span>
                <button type="button" className="underline font-semibold" title={t("mirrorTakeBackTitle")} disabled={busy} onClick={() => onTakeBack(a)}>
                  {t("mirrorTakeBack")}
                </button>
              </li>
            );
          })}
        </ul>
        <button type="button" onClick={onClose} className="mt-1 underline font-semibold">
          {tCommon("close")}
        </button>
      </div>
    </div>
  );
}
