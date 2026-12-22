import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import type AssemblyBomRow from "../../models/assemblyBomRow";
import { START_FORMAT, validateManualNumber, type ManualNumberResult, type NumNumConflict, type NestingWarning } from "../../numnum/numNum";
import { planNumNum, seasonYear, startExample } from "../../numnum/numNumPlan";
import { TOP_ASSEMBLY_ID } from "../../problems/workOrderProblems";
import { catalogProblemText } from "../../../../../shared/util/parts/parts.strings";
import { useLanguage } from "../../../i18n/language";
import { tCommon } from "../../../i18n/texts/common";
import { tNumNum as t } from "../../../i18n/texts/numNum";

/** A conflict's choice: keep its number, or type another (checked as it's typed). */
interface Choice {
  another: boolean;
  typed: string;
}

/**
 * NumNum's preview (admin only; numnum/): every proposed catalog number,
 * the numbers that can't work first (keep, or type another, checked live
 * against the catalog rules) and the nesting warnings. Apply hands the chosen
 * numbers to the page, which makes them normal edits. Styled like the
 * Publish BOM dialog; Escape or a click outside cancels.
 */
export default function NumNumDialog({
  rows,
  top,
  onApply,
  onCancel,
  topWritable = false,
  studio = false,
}: {
  /** The made rows (withoutBoughtInsides). */
  rows: AssemblyBomRow[];
  top: { name: string; number: string };
  /** The new numbers by row id (the top's, which has no row, separate: `topNumber`). */
  onApply: (numbers: Map<string, string>, topNumber?: string) => void;
  onCancel: () => void;
  /** The top assembly is in a workspace: Publish BOM writes its number to Onshape (a version can't be changed). */
  topWritable?: boolean;
  /**
   * A Part Studio's parts (the user's request, 2026-12-22): `top` is the
   * assembly their numbers name (studioAssemblyNumber), or none (the start
   * names it: AABB-C000). It isn't an item: no top number is shown or applied.
   */
  studio?: boolean;
}) {
  useLanguage();
  const [start, setStart] = useState(seasonYear());
  const startOk = START_FORMAT.test(start.trim());
  // The start's "Enter it like…" shows once it's been typed in or left, not on open (Sec, 2026-12-14): its prefill is only the year.
  const [startTouched, setStartTouched] = useState(false);
  const startError = startTouched && !startOk;
  const plan = useMemo(() => planNumNum(rows, top, startOk ? start.trim() : undefined), [rows, top, start, startOk]);
  const needsStart = plan.result.project === null;
  /** The top's number, for an assembly only (a Part Studio's "top" is just the range its parts are in). */
  const topNumber = studio ? undefined : plan.topNumber;
  const conflicts = plan.result.conflicts.filter((c) => c.code !== "noProject");
  const warnings = plan.result.nestingWarnings;

  const [choices, setChoices] = useState<ReadonlyMap<string, Choice>>(new Map());
  const choiceOf = (c: NumNumConflict): Choice => choices.get(c.id) ?? { another: false, typed: c.suggested ?? "" };
  const choose = (c: NumNumConflict, next: Partial<Choice>) => setChoices((prev) => new Map(prev).set(c.id, { ...choiceOf(c), ...next }));

  // NumNum's numbers, then the typed ones that fit (each checked with the others).
  const checks = useMemo(() => {
    const numbers = new Map(plan.result.assignments);
    const typed = new Map<string, ReturnType<typeof validateManualNumber>>();
    for (const c of conflicts) {
      const choice = choices.get(c.id);
      if (!choice?.another) continue;
      const check = validateManualNumber(plan.root, c.id, choice.typed, numbers);
      typed.set(c.id, check);
      if (check.ok) numbers.set(c.id, check.number);
    }
    numbers.delete(TOP_ASSEMBLY_ID);
    return { numbers, typed };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- conflicts come from plan
  }, [plan, choices]);
  const waiting = [...checks.typed.values()].some((c) => !c.ok);
  const count = checks.numbers.size;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  const reason = (c: NumNumConflict) =>
    t(c.code as "notNumber" | "wrongProject" | "differentParents" | "doesNotFit" | "duplicate", {
      number: c.number,
      ...c.vars,
      parent: c.vars.parent || top.name,
    });
  const warningText = (w: NestingWarning) => t(w.code, { path: w.path.join(" › "), parent: w.parent ?? "" });
  const example = `${seasonYear()}14-3001`;
  const checkText = (check: ManualNumberResult): string => {
    if (check.ok) return t("typedFits");
    const failed = check as Extract<ManualNumberResult, { ok: false }>;
    if (failed.code === "format") return t("typedFormat", { example });
    return (failed as Extract<ManualNumberResult, { code: "rules" }>).problems.map((p) => catalogProblemText(p)).join(" ");
  };

  return createPortal(
    <div className="publish-modal-overlay" onClick={onCancel}>
      <div className="publish-modal numnum-modal" role="dialog" aria-modal="true" aria-label={t("title")} onClick={(e) => e.stopPropagation()}>
        <div className="publish-modal-header">
          <h2>{t("title")}</h2>
          <p>{t(studio ? "introStudio" : "intro")}</p>
          <p className="numnum-demo-hint" role="note">
            {t("demoHint")}
          </p>
        </div>

        <div className="publish-modal-form">
          {/* Nothing has a number: the start of the numbers (kept while it's what numbers the top). */}
          {needsStart || (startOk && plan.topNumber === `${start.trim()}000`) ? (
            <label className="publish-field">
              <span>{t("startLabel")}</span>
              <input
                value={start}
                onChange={(e) => {
                  setStart(e.target.value);
                  setStartTouched(true);
                }}
                onBlur={() => setStartTouched(true)}
                dir="ltr"
                autoFocus
                inputMode="numeric"
                placeholder={startExample()}
                aria-invalid={startError || undefined}
              />
              <small className={startError ? "publish-field-required" : "opacity-80"}>
                {startError ? t("startInvalid", { example: startExample() }) : t("startHint", { example: startExample() })}
              </small>
            </label>
          ) : null}

          {topNumber && <p className="publish-check publish-check-note">{t(topWritable ? "topNumberOnPublish" : "topNumber", { number: topNumber })}</p>}

          {conflicts.length > 0 && (
            <section className="publish-checks numnum-conflicts">
              <div className="publish-checks-title">{t("conflictsTitle", { n: conflicts.length })}</div>
              <ul className="mt-1 space-y-2">
                {conflicts.map((c) => {
                  const choice = choiceOf(c);
                  const check = checks.typed.get(c.id);
                  return (
                    <li key={`${c.id}-${c.code}`} className="numnum-conflict">
                      <div>
                        <strong>
                          <bdi>{c.name}</bdi>
                        </strong>
                        : {reason(c)}
                      </div>
                      <div className="numnum-choice" role="radiogroup" aria-label={c.name}>
                        <label>
                          <input type="radio" checked={!choice.another} onChange={() => choose(c, { another: false })} /> {t("keep")}
                        </label>
                        <label>
                          <input type="radio" checked={choice.another} onChange={() => choose(c, { another: true })} /> {t("useAnother")}
                        </label>
                        {choice.another && (
                          <input
                            className="numnum-typed"
                            value={choice.typed}
                            onChange={(e) => choose(c, { typed: e.target.value })}
                            dir="ltr"
                            aria-label={t("useAnother")}
                            placeholder={c.suggested ?? example}
                          />
                        )}
                      </div>
                      {c.suggested && !choice.another && <div className="opacity-70">{t("suggested", { number: c.suggested })}</div>}
                      {check && (
                        <div className={check.ok ? "numnum-typed-ok" : "publish-field-required"} role="status">
                          {checkText(check)}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {warnings.length > 0 && (
            <section className="publish-checks numnum-warnings">
              <div className="publish-checks-title">{t("warningsTitle", { n: warnings.length })}</div>
              <ul className="mt-1 space-y-1">
                {warnings.map((w) => (
                  <li key={`${w.id}-${w.code}`} className="break-words">
                    {warningText(w)}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {!needsStart &&
            (plan.proposals.length > 0 ? (
              <section className="publish-progress publish-changes numnum-proposed">
                <div className="font-semibold">{t("proposedTitle", { n: plan.proposals.length })}</div>
                <ul className="mt-1 space-y-0.5 max-h-48 overflow-y-auto">
                  {plan.proposals.map((p) => (
                    <li key={p.id} className="break-words">
                      {t("proposedLine", { name: p.name, number: p.number })}
                    </li>
                  ))}
                </ul>
              </section>
            ) : (
              conflicts.length === 0 && warnings.length === 0 && !topNumber && <p className="opacity-80">{t("nothing")}</p>
            ))}
        </div>

        <div className="publish-modal-actions">
          <button type="button" className="publish-btn-secondary" onClick={onCancel}>
            {tCommon("cancel")}
          </button>
          <button type="button" className="publish-btn-primary" disabled={(count === 0 && !topNumber) || waiting} onClick={() => onApply(checks.numbers, topNumber)}>
            {count === 1 ? t("applyOne") : t("applyMany", { n: count })}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
