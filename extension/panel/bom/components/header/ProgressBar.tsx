/**
 * A thin progress bar: `done` of `total` (or `fraction`, 0..1, when given), as a filled track. The track and
 * bar classes set its look (Tailwind by default; the Publish dialog passes
 * its own CSS classes).
 */
export default function ProgressBar({
  done,
  total,
  fraction,
  trackClassName = "mt-1.5 h-1 w-full rounded-full bg-zinc-800 overflow-hidden",
  barClassName = "h-full bg-blue-500 transition-all duration-200",
}: {
  done: number;
  total: number;
  /** How full, 0..1 (the publish bar's partial credit); else done / total. */
  fraction?: number;
  trackClassName?: string;
  barClassName?: string;
}) {
  const share = fraction ?? done / Math.max(total, 1);
  // Floored, so the bar shows 100% only when it really is full.
  const percent = Math.max(0, Math.min(100, Math.floor(share * 100)));
  return (
    <div className={trackClassName}>
      <div className={barClassName} style={{ width: `${percent}%` }} />
    </div>
  );
}
