/**
 * The Table's status bar, like Excel's: on the left the number of items, the
 * unsaved edits (✎) and the problems to fix (a button that shows the next
 * one); on the right, for a selection of several cells, Average, Count and
 * Sum (Average and Sum only when numbers are selected).
 */
import type { SelectionStats } from "../cellGrid";

interface Props {
  items: number;
  edited: number;
  problems: number;
  onNextProblem: () => void;
  stats: SelectionStats;
  selectedCount: number;
}

const fmt = (n: number) => (Number.isInteger(n) ? n.toLocaleString() : n.toLocaleString(undefined, { maximumFractionDigits: 2 }));

export default function StatusBar({ items, edited, problems, onNextProblem, stats, selectedCount }: Props) {
  return (
    <div className="table-statusbar" role="status">
      <span>{items.toLocaleString()} {items === 1 ? "item" : "items"}</span>
      {edited > 0 && <><span className="sb-dot" /><span className="sb-edit">✎ {edited} edited</span></>}
      {problems > 0 && (
        <>
          <span className="sb-dot" />
          <button type="button" className="sb-warn" onClick={onNextProblem} title="Show the next part that needs fixing (opens its assemblies)">
            ⚠ {problems} to fix · show next ↓
          </button>
        </>
      )}
      <span className="sb-grow" />
      {selectedCount > 1 && (
        <span className="sb-stats">
          {stats.average !== null && <span>Average: <b>{fmt(stats.average)}</b></span>}
          <span>Count: <b>{stats.count}</b></span>
          {stats.numbers > 0 && <span>Sum: <b>{fmt(stats.sum)}</b></span>}
        </span>
      )}
    </div>
  );
}
