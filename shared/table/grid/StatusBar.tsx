/**
 * The Table's status bar, like Excel's: on the left the number of items, the
 * unsaved edits (✎) and the problems to fix (a button that shows the next
 * one); on the right, for a selection of several cells, Average, Count and
 * Sum (Average and Sum only when numbers are selected).
 */
import type { SelectionStats } from "../cellGrid";
import { localeOf } from "../../i18n/language";
import { strings } from "../table.strings";

interface Props {
  items: number;
  edited: number;
  problems: number;
  onNextProblem: () => void;
  stats: SelectionStats;
  selectedCount: number;
}

const fmt = (n: number) => (Number.isInteger(n) ? n.toLocaleString(localeOf()) : n.toLocaleString(localeOf(), { maximumFractionDigits: 2 }));

export default function StatusBar({ items, edited, problems, onNextProblem, stats, selectedCount }: Props) {
  const t = strings.useT();
  return (
    <div className="table-statusbar" role="status">
      <span>{items === 1 ? t("itemOne") : t("itemMany", { n: fmt(items) })}</span>
      {edited > 0 && <><span className="sb-dot" /><span className="sb-edit">{t("edited", { n: edited })}</span></>}
      {problems > 0 && (
        <>
          <span className="sb-dot" />
          <button type="button" className="sb-warn" onClick={onNextProblem} title={t("nextProblemTitle")}>
            {t("toFix", { n: problems })}
          </button>
        </>
      )}
      <span className="sb-grow" />
      {selectedCount > 1 && (
        <span className="sb-stats">
          {stats.average !== null && <span>{t("average")} <b>{fmt(stats.average)}</b></span>}
          <span>{t("count")} <b>{stats.count}</b></span>
          {stats.numbers > 0 && <span>{t("sum")} <b>{fmt(stats.sum)}</b></span>}
        </span>
      )}
    </div>
  );
}
