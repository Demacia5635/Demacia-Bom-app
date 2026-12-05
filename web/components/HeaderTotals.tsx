import { useThemeClasses } from "../hooks/useThemeClasses";

/** Numbers in a header card's middle: big value, small label (e.g. "24 parts", "130 pieces"). */
/** `inline`: value and label on one line (a compact header). */
export default function HeaderTotals({ items, inline = false }: { items: { value: string | number; label: string; title?: string }[]; inline?: boolean }) {
  const theme = useThemeClasses();
  return (
    <dl className={`flex flex-wrap ${inline ? "gap-x-5 gap-y-1" : "gap-x-6 gap-y-2"}`}>
      {items.map((item) => (
        <div key={item.label} title={item.title} className={inline ? "whitespace-nowrap" : "text-center"}>
          <dt className="sr-only">{item.label}</dt>
          <dd className={inline ? "flex items-baseline gap-1.5" : undefined}>
            <span className={`${inline ? "text-base" : "block text-xl"} font-bold tabular-nums ${theme.textHeading}`}>{item.value}</span>
            <span className={`${inline ? "" : "block "}text-xs ${theme.textMuted}`} aria-hidden="true">{item.label}</span>
          </dd>
        </div>
      ))}
    </dl>
  );
}
