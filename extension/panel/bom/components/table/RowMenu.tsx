import type { SuggestedFix } from "../../problems/problemFixes";
import { useLanguage } from "../../../i18n/language";
import { tBomUi as t } from "../../../i18n/texts/bomComponents";
import { tNumNum } from "../../../i18n/texts/numNum";

/**
 * The panel's right-click menu on a row (styled by table.css's .context-menu,
 * like the website's). Each item closes the menu, then acts.
 */
export default function RowMenu({
  x,
  y,
  problem,
  fix,
  canEdit,
  inDatabase,
  onApplyFix,
  suggestion,
  onUseSuggestion,
  onOpenWebsite,
  onCopyOnshapeLink,
  onClose,
}: {
  x: number;
  y: number;
  /** The clicked cell's work-order problem, if it has one. */
  problem: string | undefined;
  fix: SuggestedFix | null;
  /** False while loading or publishing (no edits then). */
  canEdit: boolean;
  /** The item has a database record (so the website has a page for it). */
  inDatabase: boolean;
  onApplyFix: () => void;
  /** AutoCATNUM (DEMO)'s number for the row's catalog-number problem (numberSuggestions.ts). */
  suggestion?: string;
  onUseSuggestion?: () => void;
  onOpenWebsite: () => void;
  onCopyOnshapeLink: () => void;
  onClose: () => void;
}) {
  useLanguage();
  const run = (action: () => void) => () => {
    onClose();
    action();
  };
  return (
    <div
      className="context-menu"
      role="menu"
      // Kept inside the narrow panel.
      style={{ top: Math.min(y, window.innerHeight - 140), left: Math.max(4, Math.min(x, window.innerWidth - 260)) }}
      onClick={(e) => e.stopPropagation()}
    >
      {/* AutoCATNUM's number (below) is the fix when there's no other one: no "No suggested fix" then. */}
      {problem && (fix || !suggestion) && (
        <button type="button" role="menuitem" disabled={!fix || !canEdit} title={problem} onClick={run(onApplyFix)}>
          💡 {fix ? t("menuSuggestedFix", { label: fix.label }) : t("menuNoFix")}
        </button>
      )}
      {suggestion && onUseSuggestion && (
        <button type="button" role="menuitem" disabled={!canEdit} title={tNumNum("demoHint")} onClick={run(onUseSuggestion)}>
          💡 {tNumNum("useNumber", { number: suggestion })}
        </button>
      )}
      {inDatabase && (
        <button type="button" role="menuitem" onClick={run(onOpenWebsite)}>
          {t("openWebsite")}
        </button>
      )}
      <button type="button" role="menuitem" onClick={run(onCopyOnshapeLink)}>
        {t("menuCopyLink")}
      </button>
    </div>
  );
}
