/**
 * Prints a document the site builds (the work-order PDF) from a hidden frame,
 * so the browser's print dialog can save it as a PDF and the page itself is
 * unchanged. Locked down (security review, #57), because the frame shares the
 * site's origin:
 * - sandboxed WITHOUT allow-scripts: nothing in it can run, even if a value
 *   ever slipped past escaping (allow-same-origin to write it, allow-modals
 *   for print());
 * - a Content-Security-Policy as the very first thing in <head>: no scripts,
 *   no network at all; pictures only as data: URLs, styles only inline;
 * - removed after printing (afterprint, or a long timeout as the backup).
 * The caller builds the HTML with every value through escapeHtml.
 */

/** Text for HTML, in content or a quoted attribute. */
export const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** First in <head>: a meta CSP only covers what comes after it. */
export const FRAME_CSP = "default-src 'none'; img-src data:; style-src 'unsafe-inline'";
export const FRAME_SANDBOX = "allow-same-origin allow-modals";

/** Longest the frame waits for its pictures to load. */
const IMAGE_LOAD_TIMEOUT_MS = 10000;
/** The backup removal: print() blocks until the dialog closes in most browsers; removing the frame early cancels the print in some. */
const REMOVE_AFTER_MS = 60000;

/** The whole document: `<html>` attributes, the CSP first, then the title, styles and body. */
export function frameDocument({ dir, lang, title, css, body }: { dir: "ltr" | "rtl"; lang: string; title: string; css: string; body: string }): string {
  return `<!doctype html>
<html dir="${dir === "rtl" ? "rtl" : "ltr"}" lang="${escapeHtml(lang)}"><head><meta http-equiv="Content-Security-Policy" content="${FRAME_CSP}"><meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<style>${css}</style></head>
<body>${body}</body></html>`;
}

/** Opens the print dialog for `html` (from frameDocument); `title` is the suggested file name. */
export async function printInFrame(html: string, title: string): Promise<void> {
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", FRAME_SANDBOX);
  frame.setAttribute("aria-hidden", "true");
  frame.setAttribute("tabindex", "-1");
  frame.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden;";
  document.body.appendChild(frame);

  const win = frame.contentWindow;
  const doc = frame.contentDocument;
  if (!win || !doc) {
    frame.remove();
    throw new Error("The browser didn't allow the print frame");
  }
  doc.open();
  doc.write(html);
  doc.close();

  // Wait until the pictures (data: URLs) have loaded, so none print blank.
  // (Not img.decode(): Chrome never resolves it in a hidden frame.)
  await Promise.race([
    Promise.all(Array.from(doc.images, (img) => img.complete ? undefined : new Promise<void>((resolve) => {
      img.addEventListener("load", () => resolve(), { once: true });
      img.addEventListener("error", () => resolve(), { once: true });
    }))),
    new Promise((resolve) => setTimeout(resolve, IMAGE_LOAD_TIMEOUT_MS)),
  ]);

  // The browser suggests the page title as the PDF file name.
  const previousTitle = document.title;
  document.title = title;
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    document.title = previousTitle;
    frame.remove();
  };
  win.addEventListener("afterprint", () => setTimeout(cleanup, 0));
  win.focus();
  win.print();
  setTimeout(cleanup, REMOVE_AFTER_MS);
}
