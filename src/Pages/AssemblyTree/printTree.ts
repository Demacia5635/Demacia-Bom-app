/**
 * Prints the assembly tree diagram on ONE page, or saves it as a PDF through
 * the print dialog ("Save as PDF" / "Microsoft Print to PDF"), like the
 * work order's parts PDF (util/exportPartsPdf.ts). A copy of the drawn
 * diagram goes into a hidden frame in print colours (dark on white), scaled to
 * fit the page; the page turns landscape when the tree is wider than tall.
 * Text stays text (sharp at any zoom in the PDF).
 */
import treeCss from "./assemblyTree.css?raw";

/** A4 in CSS px (96 per inch), and the page margin. */
const MM = 96 / 25.4;
const A4_LONG = 297 * MM;
const A4_SHORT = 210 * MM;
const MARGIN = 8 * MM;
/** Room for the heading above the diagram. */
const HEADING_H = 44;
/** Longest the frame waits for images. */
const IMAGE_LOAD_TIMEOUT_MS = 10000;

const escapeHtml = (text: string) =>
  text.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** The page: orientation, and the diagram's scale to fit it. */
export function fitToPage(width: number, height: number): { landscape: boolean; scale: number } {
  const landscape = width >= height;
  const pageW = (landscape ? A4_LONG : A4_SHORT) - 2 * MARGIN;
  const pageH = (landscape ? A4_SHORT : A4_LONG) - 2 * MARGIN - HEADING_H;
  // A bit under the exact fit: browsers round page sizes differently.
  return { landscape, scale: Math.min(1, pageW / width, pageH / height) * 0.98 };
}

export interface PrintTreeOptions {
  /** The diagram as drawn (.assembly-tree-canvas). */
  canvas: HTMLElement;
  /** Its unscaled size. */
  width: number;
  height: number;
  /** Heading, and the suggested PDF file name. */
  title: string;
  subtitle?: string;
}

export async function printAssemblyTree({ canvas, width, height, title, subtitle }: PrintTreeOptions): Promise<void> {
  const { landscape, scale } = fitToPage(width, height);

  const copy = canvas.cloneNode(true) as HTMLElement;
  copy.style.transform = `scale(${scale})`;
  // The page's images load lazily (only those scrolled into view): all of them here.
  copy.querySelectorAll("img").forEach((img) => img.setAttribute("loading", "eager"));

  const html = `<!doctype html>
<html><head><meta charset="utf-8">
<title>${escapeHtml(title)}</title>
<style>
${treeCss}
  @page { size: A4 ${landscape ? "landscape" : "portrait"}; margin: ${MARGIN / MM}mm; }
  html, body { margin: 0; background: #fff; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #111;
         -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  /* Print colours: dark on white (the screen's theme variables, redefined). */
  .print-tree {
    --bg-main: #fff; --bg-surface: #fff; --bg-surface-hover: #fff;
    --text-main: #111; --text-heading: #000; --text-muted: #444; --text-subdued: #666;
    --border-color: #333; --btn-primary-bg: #1e40af; --shadow-color: transparent;
    width: ${width * scale}px; height: ${height * scale}px; overflow: hidden;
  }
  .print-tree .assembly-tree-lines line { stroke: #333; }
  .print-heading { height: ${HEADING_H}px; box-sizing: border-box; }
  .print-heading h1 { font-size: 16pt; margin: 0; }
  .print-heading div { font-size: 9pt; color: #555; }
</style></head>
<body>
  <div class="print-heading"><h1>${escapeHtml(title)}</h1>${subtitle ? `<div>${escapeHtml(subtitle)}</div>` : ""}</div>
  <div class="print-tree">${copy.outerHTML}</div>
</body></html>`;

  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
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

  // Wait for the images so none print blank (not img.decode(): Chrome never
  // resolves it in a hidden frame).
  await Promise.race([
    Promise.all(
      Array.from(doc.images, (img) =>
        img.complete
          ? undefined
          : new Promise<void>((resolve) => {
              img.addEventListener("load", () => resolve(), { once: true });
              img.addEventListener("error", () => resolve(), { once: true });
            })
      )
    ),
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
  // print() blocks until the dialog closes in most browsers; afterprint is the
  // backup. Removing the frame too early cancels the print in some.
  setTimeout(cleanup, 60000);
}
