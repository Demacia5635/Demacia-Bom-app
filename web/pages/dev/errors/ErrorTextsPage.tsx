import { Fragment, useEffect, useMemo, useState } from "react";
import { inLanguage, useLanguage, type Language } from "../../../../shared/i18n/language";
import { issuesFolderUrl, setIssuesFolderUrl } from "../../../../shared/util/api/friendlyError";
import ErrorBanner from "../../../components/ErrorBanner";
import { useThemeClasses } from "../../../hooks/useThemeClasses";
import { errorSamples, sampleTrail, type ErrorSample } from "./errorSamples";
import { SharedNameForm } from "../../../auth/SharedNamePrompt";
import type { PickResult, PromptMode } from "../../../auth/sharedAccount";
import { strings as partsStrings } from "../../parts/searchParts/searchParts.strings";
import ErrorMessage from "../../../../shared/components/ErrorMessage";
import { describeError } from "../../../../shared/util/api/friendlyError";

/** A made-up folder for the preview (the real one is the server's ISSUES_FOLDER_URL). */
const SAMPLE_FOLDER = "https://drive.google.com/drive/folders/sample-issues-folder";

type Shown = "both" | Language;

/**
 * #/dev/errors, in development only (App.tsx; not in the production build or
 * its menus): every problem message (errorSamples.ts) in the real error box,
 * in English and Hebrew side by side, with sample names and numbers, for
 * reviewing the texts.
 */
export default function ErrorTextsPage() {
  const theme = useThemeClasses();
  const [shown, setShown] = useState<Shown>("both");
  const [withFolder, setWithFolder] = useState(true);

  // The sample issues folder while the page is open; the real one (if any) after.
  useEffect(() => {
    const before = issuesFolderUrl();
    setIssuesFolderUrl(withFolder ? SAMPLE_FOLDER : null);
    return () => setIssuesFolderUrl(before);
  }, [withFolder]);

  const siteLang = useLanguage();
  const samples = useMemo(() => errorSamples(), []);
  const areas = [...new Set(samples.map((s) => s.area))];
  const langs: Language[] = shown === "both" ? ["en", "he"] : [shown];
  const button = (on: boolean) => `px-3 py-1 text-sm font-semibold ${on ? "bg-blue-600 text-white" : theme.textValue}`;

  return (
    <div dir="ltr" className={`min-h-screen p-4 sm:p-6 ${theme.page}`}>
      <div className="max-w-6xl mx-auto space-y-6">
        <header className="space-y-2">
          <h1 className={`text-2xl font-bold ${theme.textHeading}`}>Error texts (development preview)</h1>
          <p className={`text-sm ${theme.textMuted}`}>
            Every problem message, made by the real code with sample names and numbers, in the real error box. {samples.length} messages.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <div className="inline-flex rounded-lg border overflow-hidden" role="group" aria-label="Language">
              {(["both", "en", "he"] as const).map((v) => (
                <button key={v} type="button" onClick={() => setShown(v)} className={button(shown === v)}>
                  {v === "both" ? "Both" : v === "en" ? "ENG" : "עבר"}
                </button>
              ))}
            </div>
            <label className={`flex items-center gap-2 text-sm ${theme.textValue}`}>
              <input type="checkbox" checked={withFolder} onChange={(e) => setWithFolder(e.target.checked)} />
              Issues folder set (sample link)
            </label>
          </div>
        </header>

        <section className="space-y-3">
          <h2 className={`text-lg font-semibold border-b pb-1 ${theme.textHeading}`}>Details of an unexpected error</h2>
          <p className={`text-sm ${theme.textMuted}`}>
            Every "Something went wrong" message ends with "Details". Here it is open, with a made-up trail: opening an assembly, editing a part, then a save the server failed.
          </p>
          <div className={`grid gap-x-4 gap-y-3 ${langs.length === 2 ? "md:grid-cols-[14rem_1fr_1fr]" : "md:grid-cols-[14rem_1fr]"}`}>
            <p className={`text-xs ${theme.textMuted} md:pt-3`}>Saving a part failed on the server (500)</p>
            {langs.map((lang) => (
              <DetailsSample key={lang} lang={lang} />
            ))}
          </div>
        </section>

        <section className="space-y-3">
          <h2 className={`text-lg font-semibold border-b pb-1 ${theme.textHeading}`}>Team account prompt</h2>
          <p className={`text-sm ${theme.textMuted}`}>
            Signing in with the team&apos;s shared Google account asks who is using it; &quot;Switch person&quot; asks the same. In the site&apos;s language (ENG / עבר at the top).
            Made-up answers: &quot;Demo&quot; matches two people, &quot;Zz&quot; nobody, &quot;!!&quot; isn&apos;t a name; anything else answers that the team account isn&apos;t set up (this page signs nobody in).
          </p>
          <div className="grid gap-4 md:grid-cols-2">
            {PROMPT_STATES.map((s) => (
              <div key={s.label} className="space-y-1">
                <p className={`text-xs ${theme.textMuted}`}>{s.label}</p>
                <div dir={siteLang === "he" ? "rtl" : "ltr"} lang={siteLang}>
                  <SharedNameForm mode={s.mode} initial={s.initial} send={sampleSend} onPicked={() => {}} onCancel={() => {}} />
                </div>
              </div>
            ))}
          </div>
        </section>

        {areas.map((area) => (
          <section key={area} className="space-y-3">
            <h2 className={`text-lg font-semibold border-b pb-1 ${theme.textHeading}`}>{area}</h2>
            <div className={`grid gap-x-4 gap-y-3 ${langs.length === 2 ? "md:grid-cols-[14rem_1fr_1fr]" : "md:grid-cols-[14rem_1fr]"}`}>
              {samples.filter((s) => s.area === area).map((s, i) => (
                <Fragment key={i}>
                  <p className={`text-xs ${theme.textMuted} md:pt-3`}>{s.when}</p>
                  {langs.map((lang) => (
                    <Sample key={lang} sample={s} lang={lang} />
                  ))}
                </Fragment>
              ))}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}

/** One message in one language, in the error box the website uses. */
function Sample({ sample, lang }: { sample: ErrorSample; lang: Language }) {
  const { title, text } = inLanguage(lang, () => ({ title: sample.title?.(), text: sample.text() }));
  return (
    <div dir={lang === "he" ? "rtl" : "ltr"} lang={lang}>
      <ErrorBanner className="p-3 rounded-lg text-sm whitespace-pre-line" title={title}>
        {text}
      </ErrorBanner>
    </div>
  );
}

/** The unexpected-error box with its details open (a made-up trail). */
function DetailsSample({ lang }: { lang: Language }) {
  const [trail] = useState(() => sampleTrail());
  const message = inLanguage(lang, () => describeError(new Error("sample")).message);
  return (
    <div dir={lang === "he" ? "rtl" : "ltr"} lang={lang}>
      <ErrorBanner className="p-3 rounded-lg text-sm" title={inLanguage(lang, () => partsStrings.t("partNotSaved"))}>
        <p>
          <ErrorMessage text={message} detail={trail.technical} sampleTrail={trail} />
        </p>
      </ErrorBanner>
    </div>
  );
}

/** The prompt's states for the preview (made-up names). */
const PROMPT_STATES: { label: string; mode: PromptMode; initial: { name: string; result: PickResult | null } }[] = [
  { label: "After signing in with the team account", mode: "pick", initial: { name: "", result: null } },
  { label: "Switch person", mode: "switch", initial: { name: "", result: null } },
  { label: "Two people have that name", mode: "pick", initial: { name: "Demo", result: { kind: "ambiguous", matches: ["Demo Cohen", "Demo Levi"] } } },
  { label: "The name isn't on the team list", mode: "pick", initial: { name: "Zz", result: { kind: "not-found" } } },
  { label: "The sign-in ran out", mode: "pick", initial: { name: "Demo", result: { kind: "sign-in" } } },
];

/** A made-up server for the preview, a little slow so "Checking…" shows. */
async function sampleSend(name: string): Promise<PickResult> {
  await new Promise((r) => setTimeout(r, 600));
  if (/^demo$/i.test(name)) return { kind: "ambiguous", matches: ["Demo Cohen", "Demo Levi"] };
  if (/^zz$/i.test(name)) return { kind: "not-found" };
  if (!/^[\p{L} .'-]+$/u.test(name)) return { kind: "bad-name" };
  return { kind: "not-set-up" };
}
