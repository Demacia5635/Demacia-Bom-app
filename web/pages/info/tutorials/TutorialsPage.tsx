import { Fragment, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { isRtl, useLanguage, type Language } from "../../../../shared/i18n/language";
import { useThemeClasses } from "../../../hooks/useThemeClasses";
import { INTRO, SECTIONS, type TutorialMedia } from "./tutorialsContent";
import { mediaFile } from "./tutorialMedia";

/**
 * Text with [[...]] islands: an on-screen label, name or key, shown a little
 * bolder in its own direction (an English name stays left to right inside
 * Hebrew, a Hebrew label right to left).
 */
function Rich({ text }: { text: string }): ReactNode {
  const parts = text.split(/\[\[(.+?)\]\]/g);
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <bdi key={i} dir="auto" className="font-medium">
        {part}
      </bdi>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    )
  );
}

/** The text without its [[...]] marks (alt text, video labels). */
const plain = (text: string): string => text.replace(/\[\[|\]\]/g, "");

/** One picture or clip, in the page's language (tutorialMedia.ts), the English file if that one is missing. */
function MediaItem({ m, lang }: { m: TutorialMedia; lang: Language }) {
  const theme = useThemeClasses();
  const base = `${import.meta.env.BASE_URL}tutorials/`;
  const [missing, setMissing] = useState<string | null>(null);
  const wanted = mediaFile(m.file, lang);
  const src = base + (missing === wanted ? m.file : wanted);
  const fallBack = () => {
    if (wanted !== m.file) setMissing(wanted);
  };
  return (
    <figure className={m.narrow ? "w-[calc(50%-0.375rem)]" : "w-full"}>
      {m.file.endsWith(".webm") || m.file.endsWith(".mp4") ? (
        <video key={src} src={src} onError={fallBack} aria-label={plain(m.alt[lang])} className="w-full rounded-lg border" autoPlay muted loop playsInline controls preload="metadata" />
      ) : (
        // A click opens the full-size picture.
        <a href={src} target="_blank" rel="noreferrer">
          <img src={src} onError={fallBack} alt={plain(m.alt[lang])} className="w-full rounded-lg border" loading="lazy" />
        </a>
      )}
      <figcaption className={`mt-1 text-xs ${theme.textMuted}`}>
        <Rich text={m.alt[lang]} />
      </figcaption>
    </figure>
  );
}

function Media({ media, lang }: { media: TutorialMedia[]; lang: Language }) {
  return (
    <div className="flex flex-wrap items-start gap-3">
      {media.map((m) => (
        <MediaItem key={m.file} m={m} lang={lang} />
      ))}
    </div>
  );
}

/** Scrolls to a heading on this page (the address keeps its route: the site uses hash routes). */
const jump = (id: string) => (e: React.MouseEvent) => {
  e.preventDefault();
  document.getElementById(id)?.scrollIntoView({ behavior: "smooth" });
};

/**
 * #/tutorials (signed-in members only; the top bar links it): how to use every
 * feature of each non-admin page of the website and of the extension panel,
 * in the language picked in the top bar (shared/i18n/language.ts; Hebrew is
 * right-to-left, set on <html>).
 */
export default function TutorialsPage() {
  const theme = useThemeClasses();
  const lang = useLanguage();
  const he = isRtl(lang);
  const card = `rounded-xl border px-5 py-4 shadow-sm space-y-4 ${theme.cardWithText}`;

  return (
    <div className={`min-h-screen p-4 sm:p-6 transition-colors duration-200 ${theme.page}`}>
      <div className="max-w-3xl mx-auto space-y-4">
        <h1 className={`text-2xl font-bold tracking-tight ${theme.textHeading}`}>{INTRO[lang].title}</h1>
        <p className={`text-sm ${theme.textValue}`}>
          <Rich text={INTRO[lang].text} />
        </p>

        <nav className={card} aria-label={he ? "תוכן" : "Contents"}>
          <ol className="list-decimal ps-5 space-y-1.5 text-sm">
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <a href={`#tut-${s.id}`} onClick={jump(`tut-${s.id}`)} className="font-medium hover:underline">
                  <Rich text={s.title[lang]} />
                </a>
                {s.topics.length > 1 && (
                  <span className={`block text-xs ${theme.textMuted}`}>
                    {s.topics.map((t, j) => (
                      <Fragment key={t.id}>
                        {j > 0 && " · "}
                        <a href={`#tut-${s.id}-${t.id}`} onClick={jump(`tut-${s.id}-${t.id}`)} className="hover:underline">
                          <Rich text={t.title[lang]} />
                        </a>
                      </Fragment>
                    ))}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </nav>

        {SECTIONS.map((s, i) => (
          <section key={s.id} id={`tut-${s.id}`} className={card}>
            <h2 className={`text-lg font-semibold ${theme.textHeading}`}>
              {i + 1}. <Rich text={s.title[lang]} />
            </h2>
            <p className="text-sm">
              <Rich text={s.purpose[lang]} />
            </p>
            {s.topics.map((t) => (
              <div key={t.id} id={`tut-${s.id}-${t.id}`} className="space-y-2 border-t pt-3">
                {s.topics.length > 1 && (
                  <h3 className={`text-base font-semibold ${theme.textHeading}`}>
                    <Rich text={t.title[lang]} />
                  </h3>
                )}
                {t.media && t.media.length > 0 && <Media media={t.media} lang={lang} />}
                <ul className="list-disc ps-5 space-y-1.5 text-sm">
                  {t.points[lang].map((p, j) => (
                    <li key={j}>
                      <Rich text={p} />
                    </li>
                  ))}
                </ul>
              </div>
            ))}
            {s.route && !s.route.includes("…") && (
              <p className="text-xs">
                <Link to={s.route} className="text-blue-500 hover:underline">
                  {he ? "מעבר לעמוד" : <>Go to the page <bdi dir="ltr">{s.route}</bdi></>}
                </Link>
              </p>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
