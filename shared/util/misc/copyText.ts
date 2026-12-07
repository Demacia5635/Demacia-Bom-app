/**
 * Puts text on the clipboard; false if it couldn't. The extension panel (a
 * frame that may not be allowed the clipboard) can route it through its shell
 * with setCopyText; otherwise the clipboard API, then the older way.
 */
let copyOverride: ((text: string) => Promise<boolean>) | null = null;

/** The panel's own way to copy (its shell), or null for the browser's. */
export function setCopyText(fn: ((text: string) => Promise<boolean>) | null): void {
  copyOverride = fn;
}

export async function copyText(text: string): Promise<boolean> {
  if (copyOverride) return copyOverride(text).catch(() => false);
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* try the older way */
  }
  try {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  } catch {
    return false;
  }
}
