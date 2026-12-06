import { useEffect, useState } from "react";
import { useThemeClasses } from "../hooks/useThemeClasses";
import { useServerDown, type ServerDown } from "../util/serverStatus";
import { strings } from "./layout.strings";

type Key = keyof typeof strings.en;

const TEXT: Record<ServerDown, { title: Key; line: Key }> = {
  updating: { title: "updatingTitle", line: "updatingLine" },
  waking: { title: "wakingTitle", line: "wakingLine" },
  database: { title: "databaseTitle", line: "databaseLine" },
  siteUpdated: { title: "siteUpdatedTitle", line: "siteUpdatedLine" },
};

const TAKING_LONG_MS = 2 * 60_000;

/**
 * The "being updated" notice (util/serverStatus.ts) over the page, under the
 * top bar, on every page: what's happening, not to make changes meanwhile,
 * and (after 2 minutes) who to tell. Gone when the server is back (the page
 * reloads). Above any open dialog, so nothing can be edited meanwhile.
 */
export default function ServerUpdatingScreen() {
  const t = strings.useT();
  const theme = useThemeClasses();
  const { down, since } = useServerDown();
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!down) return;
    const timer = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(timer);
  }, [down]);

  if (!down) return null;
  const text = TEXT[down];
  const takingLong = down !== "siteUpdated" && now - since > TAKING_LONG_MS;

  return (
    <div role="alertdialog" aria-modal="true" aria-live="polite" aria-labelledby="server-down-title" className="fixed inset-x-0 bottom-0 top-12 z-[100000] flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
      <div className={`max-w-md w-full border rounded-2xl p-6 sm:p-8 text-center space-y-3 shadow-xl ${theme.cardWithText}`}>
        {down !== "siteUpdated" && (
          <span className="relative mx-auto flex h-4 w-4" aria-hidden="true">
            <span className="absolute inline-flex h-full w-full rounded-full bg-blue-500 opacity-60 animate-ping" />
            <span className="relative inline-flex h-4 w-4 rounded-full bg-blue-500" />
          </span>
        )}
        <h2 id="server-down-title" className="text-lg font-bold">{t(text.title)}</h2>
        <p className="text-sm">{t(text.line)}</p>
        <p className="text-sm font-semibold text-amber-500">{t("dontChange")}</p>
        {down === "siteUpdated" ? (
          <button type="button" onClick={() => window.location.reload()} className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold">
            {t("reload")}
          </button>
        ) : (
          <p className={`text-xs ${theme.textMuted}`}>{t("checkingAgain")}</p>
        )}
        {takingLong && (
          <p className={`text-xs ${theme.textLabel}`}>{t("takingLong")}</p>
        )}
      </div>
    </div>
  );
}
