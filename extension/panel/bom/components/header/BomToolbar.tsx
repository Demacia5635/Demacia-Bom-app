import { Redo2, Undo2 } from "lucide-react";
import { goToProblemCell } from "../../problems/problemNavigation";
import { SEARCH_INPUT_ID, SHORTCUTS } from "../../hooks/shortcuts";
import { useLanguage } from "../../../i18n/language";
import { counted } from "../../../i18n/texts";
import { tBomUi as t } from "../../../i18n/texts/bomComponents";
import { tNumNum } from "../../../i18n/texts/numNum";

/**
 * The row of controls above the BOM table: search, the work-order problems
 * button, Expand / Collapse all, and the view toggles.
 */
export default function BomToolbar({
  search,
  setSearch,
  searching,
  searchMatchCount,
  problemCount,
  problemsOnly,
  missingNumbersOnly = false,
  onToggleProblemsOnly,
  hasRows,
  subtreeLoads,
  setAllExpanded,
  hideStandardParts,
  setHideStandardParts,
  standardPartCount,
  hideStandardAssemblies,
  setHideStandardAssemblies,
  standardAssemblyCount,
  showSize,
  setShowSize,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  editedItemCount,
  onRevertAll,
  onNumNum,
  numNumDisabled,
}: {
  search: string;
  setSearch: (value: string) => void;
  /** A search is active (Expand / Collapse all are off meanwhile). */
  searching: boolean;
  searchMatchCount: number;
  problemCount: number;
  problemsOnly: boolean;
  /** Showing only the items without a catalog number (Publish's "Show them"). */
  missingNumbersOnly?: boolean;
  onToggleProblemsOnly: () => void;
  hasRows: boolean;
  /** Sub-assemblies whose insides are loading after their standard mark was removed. */
  subtreeLoads: number;
  setAllExpanded: (expanded: boolean) => void;
  hideStandardParts: boolean;
  setHideStandardParts: (on: boolean) => void;
  standardPartCount: number;
  hideStandardAssemblies: boolean;
  setHideStandardAssemblies: (on: boolean) => void;
  standardAssemblyCount: number;
  showSize: boolean;
  setShowSize: (on: boolean) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  /** Items with unpublished edits (0 while busy: the button is off). */
  editedItemCount: number;
  onRevertAll: () => void;
  /** AutoCATNUM (DEMO), the code's NumNum (automatic catalog numbers): every signed-in member; undefined hides the button. */
  onNumNum?: () => void;
  /** Busy (loading, publishing): NumNum waits. */
  numNumDisabled?: boolean;
}) {
  useLanguage();
  return (
    <div className="assembly-bom-toolbar mb-2 flex flex-wrap items-center gap-2">
      <div className="bom-search">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setSearch("");
          }}
          id={SEARCH_INPUT_ID}
          placeholder={t("searchPlaceholder")}
          aria-label={t("searchLabel")}
          title={t("searchTitle", { key: SHORTCUTS.search })}
        />
      </div>
      <button
        type="button"
        className="bom-toolbar-btn"
        onClick={onUndo}
        disabled={!canUndo}
        title={t("undo", { key: SHORTCUTS.undo })}
        aria-label={t("undo", { key: SHORTCUTS.undo })}
      >
        <Undo2 size={14} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="bom-toolbar-btn"
        onClick={onRedo}
        disabled={!canRedo}
        title={t("redo", { key: SHORTCUTS.redo })}
        aria-label={t("redo", { key: SHORTCUTS.redo })}
      >
        <Redo2 size={14} aria-hidden="true" />
      </button>
      <button
        type="button"
        className="bom-toolbar-btn"
        onClick={onRevertAll}
        disabled={editedItemCount === 0}
        title={t("revertAllTitle", { key: SHORTCUTS.undo })}
      >
        {t("revertAll")}
      </button>
      {onNumNum && (
        <button type="button" className="bom-toolbar-btn" onClick={onNumNum} disabled={numNumDisabled} title={tNumNum("buttonTitle")}>
          {tNumNum("button")}
        </button>
      )}
      {problemCount > 0 || missingNumbersOnly ? (
        // One compact control: "⚠ N" on top (shows only those parts), « | » below (go to the previous / next one).
        <div className={`bom-problems-group ${problemsOnly ? "bom-problems-btn-active" : ""}`} role="group" aria-label={t("problemsGroup")}>
          <button
            type="button"
            className="bom-problems-count"
            onClick={() => onToggleProblemsOnly()}
            aria-pressed={problemsOnly}
            title={
              missingNumbersOnly
                ? t("showingMissing")
                : problemsOnly
                ? t("showingProblems")
                : t("problemsTitle")
            }
          >
            <span aria-hidden="true">⚠</span> {problemCount}
            <span className="sr-only"> {t(problemCount === 1 ? "srProblem" : "srProblems")}</span>
          </button>
          <span className="bom-problems-nav">
            <button
              type="button"
              onClick={() => goToProblemCell(-1, document.querySelector(".assembly-bom-page") ?? document)}
              title={t("prevProblemTitle")}
              aria-label={t("prevProblem")}
            >
              «
            </button>
            <span className="bom-problems-divider" aria-hidden="true" />
            <button
              type="button"
              onClick={() => goToProblemCell(1, document.querySelector(".assembly-bom-page") ?? document)}
              title={t("nextProblemTitle")}
              aria-label={t("nextProblem")}
            >
              »
            </button>
          </span>
        </div>
      ) : (
        hasRows && (
          <span className="bom-toolbar-note" title={t("readyTitle")}>
            {t("ready")}
          </span>
        )
      )}
      {subtreeLoads > 0 && (
        <span className="bom-toolbar-note">{t("loadingUnmarked")}</span>
      )}
      {searching && (
        <span className="bom-toolbar-note">
          {counted(t, searchMatchCount, "matchOne", "matchMany")}
        </span>
      )}
      <button
        type="button"
        className="bom-toolbar-btn"
        onClick={() => setAllExpanded(true)}
        disabled={searching}
        title={searching ? t("clearSearchFirst") : t("expandAllTitle")}
      >
        {t("expandAll")}
      </button>
      <button
        type="button"
        className="bom-toolbar-btn"
        onClick={() => setAllExpanded(false)}
        disabled={searching}
        title={searching ? t("clearSearchFirst") : t("collapseAllTitle")}
      >
        {t("collapseAll")}
      </button>
      <label className="bom-toolbar-toggle" title={t("hideStdPartsTitle")}>
        <input
          type="checkbox"
          checked={hideStandardParts}
          onChange={(e) => setHideStandardParts(e.target.checked)}
        />
        {t("hideStdParts", { n: standardPartCount })}
      </label>
      <label className="bom-toolbar-toggle" title={t("hideStdAsmTitle")}>
        <input
          type="checkbox"
          checked={hideStandardAssemblies}
          onChange={(e) => setHideStandardAssemblies(e.target.checked)}
        />
        {t("hideStdAsm", { n: standardAssemblyCount })}
      </label>
      <label
        className="bom-toolbar-toggle"
        title={t("showSizeTitle")}
      >
        <input type="checkbox" checked={showSize} onChange={(e) => setShowSize(e.target.checked)} />
        {t("showSize")}
      </label>
    </div>
  );
}
