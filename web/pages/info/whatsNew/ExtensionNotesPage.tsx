import SimpleMarkdown from "../../../components/SimpleMarkdown";
import { useThemeClasses } from "../../../hooks/useThemeClasses";
import { useExtensionVersions } from "../../../util/versions/extensionVersions";
import { parseExtensionNotes } from "./extensionNotes";
import WhatsNewTabs from "./WhatsNewTabs";

// Every extension version's release notes (publish/), bundled into this page when the site is built.
const FILES = import.meta.glob("../../../../publish/*/v*.md", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const NOTES = parseExtensionNotes(FILES);

/**
 * "What's new in the extension" (from the top bar's extension version, or the
 * tab on What's new): the next version's notes folded at the top, then every
 * released version's, newest first. The latest three are open; older ones fold.
 */
export default function ExtensionNotesPage() {
  const theme = useThemeClasses();
  const versions = useExtensionVersions();
  const inUse = versions?.version || versions?.chrome || versions?.firefox;
  const card = `rounded-xl border px-5 py-4 shadow-sm ${theme.cardWithText}`;
  return (
    <div className={`min-h-screen p-4 sm:p-6 transition-colors duration-200 ${theme.page}`}>
      <div className="max-w-3xl mx-auto space-y-4">
        <h1 className={`text-2xl font-bold tracking-tight ${theme.textHeading}`}>What&apos;s new in the extension</h1>
        <WhatsNewTabs />
        {inUse && <p className={`text-sm ${theme.textValue}`}>Extension v{inUse}</p>}
        <p className={`text-sm ${theme.textMuted}`}>What each version of the extension changed, newest first.</p>
        {NOTES.next && (
          <details className={card}>
            <summary className={`cursor-pointer font-semibold ${theme.textHeading}`}>
              Next version ({NOTES.next.planned ? `${NOTES.next.planned}, ` : ""}not released yet)
            </summary>
            <div className="mt-3">
              <SimpleMarkdown text={NOTES.next.text} skipTitle />
            </div>
          </details>
        )}
        {NOTES.versions.map(({ version, text }, i) => (
          <details key={version.join(".")} open={i < 3} className={card}>
            <summary className={`cursor-pointer font-semibold ${theme.textHeading}`}>
              Version {version.join(".")}
              {i === 0 && <span className="ml-2 rounded-full bg-blue-500/15 px-2 py-0.5 text-xs font-semibold text-blue-500">Latest</span>}
            </summary>
            <div className="mt-3">
              <SimpleMarkdown text={text} skipTitle />
            </div>
          </details>
        ))}
      </div>
    </div>
  );
}
