/**
 * Options the website can set for the shell without a new install
 * (`/panel/shell-config.json`, read by the background hourly and cached here).
 * Today: which Onshape tabs get the in-page "BOM" button. Anything missing
 * or malformed falls back to assemblies only.
 */

export interface ShellOptions {
  /** Element types that get the "BOM" button ("assembly", later "partstudio"). */
  buttonOn: string[];
}

export const DEFAULT_SHELL_OPTIONS: ShellOptions = { buttonOn: ["assembly"] };
export const SHELL_OPTIONS_KEY = "shellOptions";

/** Keeps only what the shell understands, from whatever the website served. */
export function parseShellOptions(raw: unknown): ShellOptions {
  const buttonOn = (raw as { buttonOn?: unknown })?.buttonOn;
  const types = Array.isArray(buttonOn) ? buttonOn.filter((t): t is string => t === "assembly" || t === "partstudio") : [];
  return { buttonOn: types.length > 0 ? types : DEFAULT_SHELL_OPTIONS.buttonOn };
}

export async function readShellOptions(): Promise<ShellOptions> {
  try {
    return parseShellOptions((await chrome.storage.local.get(SHELL_OPTIONS_KEY))[SHELL_OPTIONS_KEY]);
  } catch {
    return DEFAULT_SHELL_OPTIONS;
  }
}
