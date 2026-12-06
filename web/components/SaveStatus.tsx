import { useEffect, useSyncExternalStore } from "react";
import { clearFailedSaves, currentSaveState, subscribeSaveState } from "../util/saveTracker";
import { strings } from "./components.strings";

const SHOWN = {
  saving: { text: "saving", className: "text-zinc-500" },
  saved: { text: "saved", className: "text-emerald-600" },
  error: { text: "notSaved", className: "text-red-500 font-semibold" },
} as const;

/**
 * "Saving… / Saved ✓ / Not saved" for the page's edits (util/saveTracker.ts),
 * next to its table. The red error box above says what failed.
 */
export default function SaveStatus() {
  const t = strings.useT();
  const state = useSyncExternalStore(subscribeSaveState, currentSaveState);
  // A page's failed edits are its own: forget them when it closes.
  useEffect(() => clearFailedSaves, []);
  if (state === "idle") return <span className="text-xs" aria-live="polite" />;
  const shown = SHOWN[state];
  return (
    <span className={`text-xs ${shown.className}`} role="status" aria-live="polite">
      {t(shown.text)}
    </span>
  );
}
