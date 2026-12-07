import { useSyncExternalStore } from "react";
import { inLanguage, type Language } from "../i18n/language";
import { issuesFolderUrl, subscribeIssuesFolderUrl, unexpectedMessage } from "../util/api/friendlyError";
import { strings } from "../util/api/api.strings";
import { openExternal } from "../util/misc/openExternal";

const LANGUAGES: Language[] = ["en", "he"];

/**
 * An error's text, as made by errorNote / errorSentence / describeError. When
 * it holds the "Something went wrong… send it to <admin>." sentence and the
 * server names an issues folder (ISSUES_FOLDER_URL), a link to that folder
 * follows the sentence: "Or put it in the issues folder." (new tab), in the
 * sentence's language. Without a folder the text is shown as it is. For the
 * website's error boxes and toasts, and the extension panel's.
 */
export default function ErrorMessage({ text }: { text: string }) {
  const url = useSyncExternalStore(subscribeIssuesFolderUrl, issuesFolderUrl, issuesFolderUrl);
  if (url) {
    for (const lang of LANGUAGES) {
      const sentence = inLanguage(lang, unexpectedMessage);
      const at = text.indexOf(sentence);
      if (at < 0) continue;
      const end = at + sentence.length;
      return (
        <>
          <Unbroken text={text.slice(0, end)} /> <IssuesFolderLink url={url} lang={lang} />
          <Unbroken text={text.slice(end)} />
        </>
      );
    }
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
