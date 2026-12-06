import SimpleMarkdown from "../../../components/SimpleMarkdown";
import { useThemeClasses } from "../../../hooks/useThemeClasses";
import { latestExtensionVersion, useExtensionVersions } from "../../../util/versions/extensionVersions";
import { parseExtensionNotes } from "./extensionNotes";
import WhatsNewTabs from "./WhatsNewTabs";
import { fillInNodes } from "../../../components/fillInNodes";
import { strings } from "./whatsNew.strings";

// Every extension version's release notes (publish/), bundled into this page when the site is built.
const FILES = import.meta.glob("../../../../publish/*/v*.md", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const NOTES = parseExtensionNotes(FILES);

/**
 * "What's new in the extension" (from the top bar's extension version, or the
 * tab on What's new): the next version's notes folded at the top, then every
 * released version's, newest first. The latest three are open; older ones fold.
 */
export default function ExtensionNotesPage() {
  const t = strings.useT();
  const theme = useThemeClasses();
  const versions = useExtensionVersions();
  const inUse = latestExtensionVersion(versions);
  const card = `rounded-xl border px-5 py-4 shadow-sm ${theme.cardWithText}`;
  return (
    <div className={`min-h-screen p-4 sm:p-6 transition-colors duration-200 ${theme.page}`}>
      <div className="max-w-3xl mx-auto space-y-4">
        <h1 className={`text-2xl font-bold tracking-tight ${theme.textHeading}`}>{t("extensionTitle")}</h1>
        <WhatsNewTabs />
        {inUse && <p className={`text-sm ${theme.textValue}`}>{fillInNodes(t("extensionVersion"), { version: <bdi dir="ltr">{inUse}</bdi> })}</p>}
        <p className={`text-sm ${theme.textMuted}`}>{t("extensionIntro")}</p>
        {NOTES.next && (
          <details className={card}>
            <summary className={`cursor-pointer font-semibold ${theme.textHeading}`}>
              {NOTES.next.planned ? t("nextVersionPlanned", { planned: NOTES.next.planned }) : t("nextVersion")}
            </summary>
            <div className="mt-3">
              <SimpleMarkdown text={NOTES.next.text} skipTitle />
            </div>
          </details>
        )}
        {NOTES.versions.map(({ version, text }, i) => (
          <details key={version.join(".")} open={i < 3} className={card}>
            <summary className={`cursor-pointer font-semibold ${theme.textHeading}`}>
              {t("version", { version: version.join(".") })}
              {i === 0 && <span className="ms-2 rounded-full bg-blue-500/15 px-2 py-0.5 text-xs font-semibold text-blue-500">{t("latest")}</span>}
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
