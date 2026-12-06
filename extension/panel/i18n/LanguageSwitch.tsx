import { setLanguage, useLanguage, type Language } from "./language";

const CHOICES: { lang: Language; label: string; title: string }[] = [
  { lang: "en", label: "ENG", title: "English" },
  { lang: "he", label: "עבר", title: "עברית" },
];

/**
 * ENG / עבר at the panel header's top left: the panel's words and direction
 * (Hebrew is right to left). Kept per browser, the same as on the website.
 */
export default function LanguageSwitch() {
  const lang = useLanguage();
  return (
    <div className="panel-lang-switch" role="group" aria-label="Language / שפה" dir="ltr">
      {CHOICES.map((c) => (
        <button
          key={c.lang}
          type="button"
          lang={c.lang}
          className={c.lang === lang ? "panel-lang-option panel-lang-active" : "panel-lang-option"}
          aria-pressed={c.lang === lang}
          title={c.title}
          onClick={() => setLanguage(c.lang)}
        >
          {c.label}
        </button>
      ))}
    </div>
  );
}
