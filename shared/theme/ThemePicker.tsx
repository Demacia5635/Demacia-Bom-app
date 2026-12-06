/**
 * The theme picker: a palette button that opens a small popover (a triangle
 * pointing up at the button) with one circle per theme, each drawn from that
 * theme's background, surface and accent. The popover takes the colours of
 * the theme under the pointer (or the chosen one), as a preview.
 *
 * Controlled: the host keeps the choice and its storage (the website in
 * useThemeSync, the panel in its own theme module) and applies it.
 * Keyboard: the button opens it; arrow keys move between themes and choose;
 * Enter or Esc closes it and puts focus back on the button.
 * Narrow hosts (the extension panel, 360-440 px): when one row doesn't fit,
 * the circles wrap to rows of 3, and the popover is moved to stay inside the
 * window (its triangle still points at the button).
 */
import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { THEMES, themeInfo, type ThemeId, type ThemeInfo } from "./themes";
import { isRtl, useLanguage } from "../i18n/language";
import { strings } from "./theme.strings";

interface ThemePickerProps {
  value: ThemeId;
  onChange: (id: ThemeId) => void;
  themes?: readonly ThemeInfo[];
  /** Classes for the trigger button (to match the host's other icon buttons). */
  buttonClassName?: string;
}

/** The least room kept between the popover and the window's edges (px). */
const EDGE = 8;

const circle = (t: ThemeInfo): CSSProperties => ({
  background: `conic-gradient(${t.swatch.background} 0 50%, ${t.swatch.surface} 50% 80%, ${t.swatch.accent} 80% 100%)`,
});

export default function ThemePicker({ value, onChange, themes = THEMES, buttonClassName = "" }: ThemePickerProps) {
  const tr = strings.useT();
  const rtl = isRtl(useLanguage());
  const [open, setOpen] = useState(false);
  const [hovered, setHovered] = useState<ThemeId | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const popRef = useRef<HTMLDivElement>(null);
  const groupRef = useRef<HTMLDivElement>(null);
  const labelId = useId();
  // Fitting a narrow window: rows of 3, and a sideways move (px) to stay inside it.
  const [compact, setCompact] = useState(false);
  const [shift, setShift] = useState(0);
  const [measure, setMeasure] = useState(0);

  const close = (focusButton: boolean) => {
    setOpen(false);
    setHovered(null);
    setCompact(false);
    setShift(0);
    if (focusButton) buttonRef.current?.focus();
  };

  // Closes on a press outside, and on Esc from anywhere.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => { if (!rootRef.current?.contains(e.target as Node)) close(false); };
    const onKey = (e: globalThis.KeyboardEvent) => { if (e.key === "Escape") { e.stopPropagation(); close(true); } };
    window.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    return () => { window.removeEventListener("pointerdown", onDown, true); window.removeEventListener("keydown", onKey, true); };
  }, [open]);

  // Fit the window. Wrap to rows of 3 when one row (its natural width, plus
  // the popover's padding and border) is wider than the room: the window's
  // width, scrollbar excluded, less EDGE each side. Then move it inside, from
  // where it would be with no move. Again after the window is resized.
  useLayoutEffect(() => {
    const el = popRef.current;
    const group = groupRef.current;
    if (!open || !el || !group) return;
    const width = document.documentElement.clientWidth;
    const room = width - 2 * EDGE;
    el.style.maxWidth = `${room}px`; // the popover's cap (border-box), set here as it's measured
    if (!compact && group.scrollWidth + (el.offsetWidth - group.clientWidth) > room) {
      setCompact(true);
      return;
    }
    const r = el.getBoundingClientRect();
    const left = r.left - shift;
    const right = r.right - shift;
    const move = left < EDGE ? EDGE - left : right > width - EDGE ? width - EDGE - right : 0;
    if (move !== shift) setShift(move);
  }, [open, compact, measure]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!open) return;
    const onResize = () => {
      setCompact(false);
      setShift(0);
      setMeasure((n) => n + 1);
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [open]);

  // Focus the chosen theme when it opens.
  useEffect(() => {
    if (open) optionRefs.current[Math.max(0, themes.findIndex((t) => t.id === value))]?.focus();
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  const onOptionKey = (e: KeyboardEvent, i: number) => {
    // Right-to-left (Hebrew), the themes run the other way: ← is the next one.
    const forward = rtl ? "ArrowLeft" : "ArrowRight";
    const back = rtl ? "ArrowRight" : "ArrowLeft";
    const step = e.key === forward || e.key === "ArrowDown" ? 1 : e.key === back || e.key === "ArrowUp" ? -1 : 0;
    if (step) {
      e.preventDefault();
      const next = (i + step + themes.length) % themes.length;
      onChange(themes[next].id);
      optionRefs.current[next]?.focus();
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      const next = e.key === "Home" ? 0 : themes.length - 1;
      onChange(themes[next].id);
      optionRefs.current[next]?.focus();
    } else if (e.key === "Enter") {
      e.preventDefault();
      close(true);
    }
  };

  const shown = themeInfo(hovered ?? value).swatch;
  // A theme's name: translated by id, else its own label (a theme added later).
  const nameOf = (theme: ThemeInfo) => (theme.id in strings.en ? tr(theme.id as keyof typeof strings.en) : theme.label);
  const pop: CSSProperties = { background: shown.surface, color: shown.text, borderColor: shown.border };

  return (
    <div ref={rootRef} className="relative inline-flex">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => (open ? close(false) : setOpen(true))}
        aria-label={tr("theme")}
        aria-haspopup="dialog"
        aria-expanded={open}
        title={tr("theme")}
        className={buttonClassName}
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.8 1.8-1.7 0-.5-.2-.9-.5-1.2-.3-.3-.5-.7-.5-1.2 0-.9.8-1.7 1.8-1.7H17a4 4 0 0 0 4-4c0-4.4-4-8.2-9-8.2Z" />
          <circle cx="7.5" cy="11.5" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="10.5" cy="7.5" r="1.2" fill="currentColor" stroke="none" />
          <circle cx="15" cy="7.5" r="1.2" fill="currentColor" stroke="none" />
        </svg>
      </button>

      {open && (
        <div
          ref={popRef}
          role="dialog"
          aria-labelledby={labelId}
          // Under the button, lined up with its outer edge (the right; the left in Hebrew).
          className="absolute top-full mt-3 z-50 w-max rounded-xl border shadow-2xl p-3 transition-colors duration-150"
          style={{ ...pop, ...(rtl ? { left: 0 } : { right: 0 }), boxSizing: "border-box", ...(shift ? { transform: `translateX(${shift}px)` } : {}) }}
        >
          {/* The triangle pointing up at the button (a square turned 45°, same colours as the box). */}
          <span
            aria-hidden="true"
            className="absolute -top-[7px] w-3 h-3 rotate-45 border-l border-t transition-colors duration-150"
            // Moved back by the popover's own move, so it stays under the button.
            style={{ ...(rtl ? { left: Math.max(EDGE, 11 - shift) } : { right: Math.max(EDGE, 11 + shift) }), background: shown.surface, borderColor: shown.border }}
          />
          <div id={labelId} className="text-xs font-semibold uppercase tracking-wider mb-2 px-1" style={{ color: shown.muted }}>
            {tr("theme")}
          </div>
          <div ref={groupRef} role="radiogroup" aria-labelledby={labelId} className="flex items-stretch gap-1"
            // Rows of 3 as an inline style: the panel's CSS has no grid-cols-3 of its own.
            style={compact ? { display: "grid", gridTemplateColumns: "repeat(3, max-content)" } : undefined}
            onMouseLeave={() => setHovered(null)}>
            {themes.map((t, i) => {
              const checked = t.id === value;
              // A thin divider between the light looks and the dark ones.
              // (Not in rows of 3: it would split a row.)
              const divider = !compact && i > 0 && themes[i - 1].base !== t.base;
              return (
                <Fragment key={t.id}>
                  {divider && <span aria-hidden="true" className="w-px mx-1 self-stretch" style={{ background: shown.border }} />}
                  <button
                    ref={(el) => { optionRefs.current[i] = el; }}
                    type="button"
                    role="radio"
                    aria-checked={checked}
                    tabIndex={checked ? 0 : -1}
                    onClick={() => onChange(t.id)}
                    onMouseEnter={() => setHovered(t.id)}
                    onKeyDown={(e) => onOptionKey(e, i)}
                    className="shrink-0 flex flex-col items-center gap-1.5 rounded-lg px-2 py-2 w-[72px] outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                    style={{ background: hovered === t.id ? shown.border : "transparent" }}
                  >
                    <span
                      className="block w-9 h-9 rounded-full"
                      style={{
                        ...circle(t),
                        boxShadow: checked ? `0 0 0 2px ${shown.surface}, 0 0 0 4px ${shown.accent}` : `inset 0 0 0 1px ${t.swatch.border}, 0 0 0 1px ${shown.border}`,
                      }}
                    />
                    <span className="text-xs whitespace-nowrap" style={{ color: checked ? shown.text : shown.muted, fontWeight: checked ? 600 : 400 }}>
                      {nameOf(t)}
                    </span>
                  </button>
                </Fragment>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
