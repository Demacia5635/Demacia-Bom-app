import { useSyncExternalStore } from "react";
import { inLanguage, type Language } from "../i18n/language";
import { issuesFolderUrl, subscribeIssuesFolderUrl, unexpectedMessage } from "../util/api/friendlyError";
import { strings } from "../util/api/api.strings";
import { openExternal } from "../util/misc/openExternal";
import ErrorDetails from "./ErrorDetails";
import type { TrailStep } from "../util/debug/trail";

const LANGUAGES: Language[] = ["en", "he"];

/** The technical line inside a note's text (errorNote: " (…)" between U+2066 and U+2069). */
const TECHNICAL = /\u2066\((.*?)\)\u2069/;

/**
 * An error's text, as made by errorNote / errorSentence / describeError. When
 * it holds the "Something went wrong… send it to <admin>." sentence:
 * - if the server names an issues folder (ISSUES_FOLDER_URL), "Or put it in the
 *   issues folder." (new tab) follows the sentence, in its language;
 * - a "Details" toggle ends it (ErrorDetails: versions, page, the steps just
 *   before), with `detail` (the technical line) or the one in the text.
 * Other text is shown as it is. For the website's error boxes and toasts, and
 * the extension panel's. `onDetailsOpen`: a toast stays up while they're read.
 */
export default function ErrorMessage({ text, detail, onDetailsOpen, sampleTrail }: {
  text: string;
  detail?: string;
  onDetailsOpen?: () => void;
  /** A made-up trail, shown open (the development preview #/dev/errors). */
  sampleTrail?: { at: number; steps: TrailStep[] };
}) {
  const url = useSyncExternalStore(subscribeIssuesFolderUrl, issuesFolderUrl, issuesFolderUrl);
  for (const lang of LANGUAGES) {
    const sentence = inLanguage(lang, unexpectedMessage);
    const at = text.indexOf(sentence);
    if (at < 0) continue;
    const end = at + sentence.length;
    const rest = text.slice(end);
    return (
      <>
        <Unbroken text={text.slice(0, end)} />
        {url && <> <IssuesFolderLink url={url} lang={lang} /></>}
        <Unbroken text={rest} />
        <ErrorDetails
          lang={lang}
          technical={detail || TECHNICAL.exec(rest)?.[1]}
          onOpen={onDetailsOpen}
          {...(sampleTrail ? { ...sampleTrail, defaultOpen: true } : {})}
        />
      </>
    );
  }
  return <Unbroken text={text} />;
}

/** A catalog number or range (2710-4201, 2710-11xx): one piece. */
const CATALOG = /(\d{4}-[\dx]{4})/;

/**
 * The text with each catalog number kept on one line: broken at its "-", a
 * number inside a Hebrew sentence comes out in the wrong order.
 */
function Unbroken({ text }: { text: string }) {
  const parts = text.split(CATALOG);
  if (parts.length === 1) return <>{text}</>;
  return (
    <>
      {parts.map((part, i) =>
        i % 2 === 1 ? (
          <span key={i} className="whitespace-nowrap">
            {part}
          </span>
        ) : (
          part
        )
      )}
    </>
  );
}

/** "Or put it in the issues folder." with the folder's words linked. */
export function IssuesFolderLink({ url, lang }: { url: string; lang: Language }) {
  const [before, after = ""] = inLanguage(lang, () => strings.t("issuesFolder")).split("{link}");
  return (
    <span>
      {before}
      {/* Opened through openExternal: in the hosted panel (an iframe) the shell opens the tab; elsewhere window.open. The href stays, for copying. */}
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => {
          e.preventDefault();
          openExternal(url);
        }}
        className="underline font-semibold"
      >
        {inLanguage(lang, () => strings.t("issuesFolderLink"))}
      </a>
      {after}
    </span>
  );
}
