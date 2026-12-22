import { useThemeSync } from "../hooks/useThemeSync";
import { useThemeClasses } from "../hooks/useThemeClasses";

interface ViewOption<K extends string> {
  key: K;
  label: string;
  title?: string;
}

/**
 * "View: A | B | C": a row of joined buttons, the chosen one in blue. Used
 * above the BOM table (Single-level / Structured / Flattened) and above the
 * Item Master and Standard items lists (Cards / Table), at the start of the row.
 */
export default function ViewSwitch<K extends string>({
  label,
  groupLabel,
  options,
  value,
  onChange,
}: {
  /** "View:" */
  label: string;
  /** What the group switches, for screen readers. */
  groupLabel: string;
  options: ViewOption<K>[];
  value: K;
  onChange: (key: K) => void;
}) {
  const { isLight } = useThemeSync();
  const theme = useThemeClasses();
  return (
    <>
      <span className={`text-sm ${theme.textMuted}`}>{label}</span>
      <div className={`inline-flex rounded-lg border overflow-hidden ${isLight ? "border-zinc-300" : "border-zinc-700"}`} role="group" aria-label={groupLabel}>
        {options.map((o) => (
          <button
            key={o.key}
            type="button"
            title={o.title}
            aria-pressed={value === o.key}
            onClick={() => onChange(o.key)}
            className={`px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors ${
              value === o.key
                ? "bg-blue-600 text-white"
                : isLight
                  ? "bg-white text-zinc-700 hover:bg-zinc-100"
                  : "bg-zinc-900 text-zinc-300 hover:bg-zinc-800"
            }`}
          >
            {o.label}
          </button>
        ))}
      </div>
    </>
  );
}
