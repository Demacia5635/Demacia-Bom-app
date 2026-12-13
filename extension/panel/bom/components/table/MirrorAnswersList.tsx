import { quoted, quotedList } from "../../rows/sameParts";
import { mirrorQuestionKey, type MirrorAnswer } from "../../rows/mirrorCopies";
import { useLanguage } from "../../../i18n/language";
import { tBomUi as t } from "../../../i18n/texts/bomComponents";

/** The names an answer was asked with (as last seen in this assembly's tree). */
export interface MirrorAnswerNames {
  mirrored: string[];
  original: string;
}

/**
 * In the mirrored-copies card: every answer about mirrored copies in this top
 * assembly, newest first, each with what was answered and "Take back" (the
 * question is asked again). A box that opens like the Publish dialog's list
 * of changes (the user's choice, 2026-12-13).
 */
export default function MirrorAnswersList({
  answers,
  names,
  busy,
  onTakeBack,
}: {
  answers: MirrorAnswer[];
  /** By mirrorQuestionKey; an answer without names is about an item no longer in the tree. */
  names: ReadonlyMap<string, MirrorAnswerNames>;
  /** A take-back is being saved, or the BOM is loading: the buttons wait. */
  busy: boolean;
  onTakeBack: (answer: MirrorAnswer) => void;
}) {
  useLanguage();
  if (answers.length === 0) return null;
  const newestFirst = [...answers].sort((a, b) => String(b.at ?? "").localeCompare(String(a.at ?? "")));
  const answerText = (a: MirrorAnswer) =>
    a.kind === "kit" ? t(a.same ? "mirrorSameAssembly" : "mirrorNotSameAssembly") : t(a.same ? "mirrorSamePart" : "mirrorNotSamePart");
  return (
    <details className="publish-progress publish-changes mirror-answers mt-2" aria-label={t("mirrorAnswersTitle")} data-trail="off">
      <summary className="cursor-pointer">
        <strong>{answers.length === 1 ? t("mirrorSavedCountOne") : t("mirrorSavedCountMany", { n: answers.length })}</strong>
      </summary>
      <ul className="mt-1 space-y-0.5 max-h-48 overflow-y-auto">
        {newestFirst.map((a) => {
          const key = mirrorQuestionKey({ kind: a.kind, mirroredKey: a.mirrored, originalKey: a.original });
          const n = names.get(key);
          return (
            <li key={key} className="mirror-answers-row break-words">
              <span>
                {n
                  ? t("mirrorAnswerLine", { mirrored: quotedList(n.mirrored), original: quoted(n.original), answer: answerText(a) })
                  : `${t("mirrorItemGone")}: ${answerText(a)}`}
              </span>
              <button type="button" className="bom-toolbar-btn" title={t("mirrorTakeBackTitle")} disabled={busy} onClick={() => onTakeBack(a)}>
                {t("mirrorTakeBack")}
              </button>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
