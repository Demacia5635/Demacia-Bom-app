import { Link } from "react-router-dom";
import SimpleMarkdown from "../../../components/SimpleMarkdown";
import { useThemeClasses } from "../../../hooks/useThemeClasses";
import { extensionVersionLabel, useExtensionVersions } from "../../../util/versions/extensionVersions";
import WhatsNewTabs from "./WhatsNewTabs";
import { fillInNodes } from "../../../components/fillInNodes";
import { strings } from "./whatsNew.strings";

// Every website version's update log, bundled into this page when the site is built.
const LOGS = import.meta.glob("../../../changelog/v*.md", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

/** "v2.0.1.md" → [2, 0, 1]. */
const versionOf = (path: string): number[] =>
  (path.match(/v(\d+)\.(\d+)\.(\d+)\.md$/) ?? []).slice(1).map(Number);

const VERSIONS = Object.entries(LOGS)
  .map(([path, text]) => ({ version: versionOf(path), text }))
  .filter((v) => v.version.length === 3)
  .sort((a, b) => b.version[0] - a.version[0] || b.version[1] - a.version[1] || b.version[2] - a.version[2]);

/**
 * "What's new" (QW21, from the top bar's version): every website version's
 * update log, newest first. The latest three are open; older ones fold.
 */
export default function WhatsNewPage() {
  const t = strings.useT();
  const theme = useThemeClasses();
  const extensionLabel = extensionVersionLabel(useExtensionVersions());
  return (
    <div className={`min-h-screen p-4 sm:p-6 transition-colors duration-200 ${theme.page}`}>
      <div className="max-w-3xl mx-auto space-y-4">
        <h1 className={`text-2xl font-bold tracking-tight ${theme.textHeading}`}>{t("title")}</h1>
        <WhatsNewTabs />
        {/* The versions in use (the top bar shows them too, on wider screens); the extension one opens its notes. */}
        <p className={`text-sm ${theme.textValue}`}>
          {fillInNodes(t("websiteVersion"), { version: <bdi dir="ltr">{typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "?"}</bdi> })}
          {extensionLabel && (
            <>
              {" · "}
              <Link to="/whatsnew/extension" className="hover:underline hover:text-blue-500">
                {extensionLabel.charAt(0).toUpperCase() + extensionLabel.slice(1)}
              </Link>
            </>
          )}
        </p>
        <p className={`text-sm ${theme.textMuted}`}>{t("websiteIntro")}</p>
        {VERSIONS.map(({ version, text }, i) => (
          <details key={version.join(".")} open={i < 3} className={`rounded-xl border px-5 py-4 shadow-sm ${theme.cardWithText}`}>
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
