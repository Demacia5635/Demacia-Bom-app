import type { Language } from "../../../../shared/i18n/language";

/**
 * The picture or clip to show in a language: the Hebrew tutorial shows
 * name.he.webp / name.he.webm (recorded with the site in עבר), the English one
 * the file itself. A missing Hebrew file falls back to the English one (the
 * page swaps it in when the Hebrew file fails to load).
 */
export function mediaFile(file: string, lang: Language): string {
  if (lang !== "he") return file;
  const dot = file.lastIndexOf(".");
  return dot > 0 ? `${file.slice(0, dot)}.he${file.slice(dot)}` : file;
}
