import { isRtl, setLanguage, useLanguage } from "../../shared/i18n/language";

/**
 * ENG | עבר: the whole website's language (shared/i18n/language.ts; Hebrew is
 * right-to-left). Kept left-to-right so the two buttons don't swap places.
 * Phones: only the language to switch to (room in the top bar).
 */
export default function LanguageSwitch({ hoverClassName }: { hoverClassName: string }) {
  const he = isRtl(useLanguage());
  const button = (active: boolean) =>
    `px-1.5 py-1 rounded-md text-xs font-semibold transition-colors ${active ? "bg-blue-600 text-white" : hoverClassName}`;
  return (
    <div dir="ltr" role="group" aria-label={he ? "שפה" : "Language"} className="flex items-center gap-0.5">
      <button type="button" lang="en" className={`${button(!he)} ${he ? "" : "hidden sm:block"}`} aria-pressed={!he} onClick={() => setLanguage("en")}>
        ENG
      </button>
      <button type="button" lang="he" className={`${button(he)} ${he ? "hidden sm:block" : ""}`} aria-pressed={he} onClick={() => setLanguage("he")}>
        עבר
      </button>
    </div>
  );
}
