import { useEffect, useState } from "react";
import { useThemeClasses } from "../util/misc/useThemeClasses";
import { useServerDown, type ServerDown } from "../util/serverStatus";

const TEXT: Record<ServerDown, { title: string; line: string }> = {
  updating: { title: "The server is being updated", line: "Back in a moment: this page will continue by itself." },
  waking: { title: "Waking up the server", line: "It sleeps when nobody's using it. This takes about 30–60 seconds." },
  database: { title: "The database is reconnecting", line: "Back in a moment: this page will continue by itself." },
  siteUpdated: { title: "The website was just updated", line: "Reload the page to get the new version." },
};

const TAKING_LONG_MS = 2 * 60_000;

/**
 * The "being updated" notice (util/serverStatus.ts) over the page, under the
 * top bar, on every page: what's happening, not to make changes meanwhile,
 * and (after 2 minutes) who to tell. Gone when the server is back (the page
 * reloads). Above any open dialog, so nothing can be edited meanwhile.
 */
export default function ServerUpdatingScreen() {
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
        <h2 id="server-down-title" className="text-lg font-bold">{text.title}</h2>
        <p className="text-sm">{text.line}</p>
        <p className="text-sm font-semibold text-amber-500">Please don&apos;t make changes until it&apos;s back; they may not be saved.</p>
        {down === "siteUpdated" ? (
          <button type="button" onClick={() => window.location.reload()} className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-semibold">
            Reload
          </button>
        ) : (
          <p className={`text-xs ${theme.textMuted}`}>Checking again every few seconds…</p>
        )}
        {takingLong && (
          <p className={`text-xs ${theme.textLabel}`}>Taking longer than usual. If it doesn&apos;t come back in a few minutes, tell Eyal.</p>
        )}
      </div>
    </div>
  );
}
