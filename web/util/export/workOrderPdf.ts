/**
 * The work order as one compact PDF (#57): its details at the top (number,
 * assembly, owner, dates, progress, comments), then every part shown, one
 * short row each with a small picture and all its work-order data. No links,
 * no STL or Parasolid: it's for reading and printing. The browser's print
 * dialog saves it ("Save as PDF").
 *
 * Built as HTML with every value through escapeHtml, printed from the locked
 * frame (printFrame.ts). Pictures come only from our own image routes
 * (fetchImageBlob, with the usual sign-in), redrawn onto a canvas and saved
 * as small JPEG data: URLs, which strips anything embedded in the file; a
 * picture that can't be read is left out (never its original address).
 */
import { fetchImageBlob } from "../../../shared/util/api/ApiService";
import { getLanguage, isRtl } from "../../../shared/i18n/language";
import { escapeHtml, frameDocument, printInFrame } from "./printFrame";
import { strings } from "../util.strings";

/** One part's row: its picture and the cells, in the order of `columns`. */
export interface PdfRow {
  /** A record image src (recordImageSrc); "" for none. */
  imageSrc: string;
  cells: string[];
}

export interface PdfColumn {
  label: string;
  /** How the column is drawn: codes (left-to-right), the name, the quantity, short values, or longer text. */
  kind?: "code" | "name" | "qty" | "num" | "text";
}

export interface WorkOrderPdfOptions {
  /** "Work order 1042": the heading and the suggested file name. */
  title: string;
  /** "Label: value" under the heading; empty values are left out. */
  facts: { label: string; value: string }[];
  /** The work order's comments, under the facts. */
  comments?: string;
  columns: PdfColumn[];
  rows: PdfRow[];
  /** Called as pictures load, to show progress. */
  onProgress?: (loaded: number, total: number) => void;
}

/** Pictures are shrunk to this many pixels on their long side: sharp enough at 11 mm, small in the PDF. */
const IMAGE_MAX_PX = 160;
/** Pictures loaded at once. */
const IMAGE_CONCURRENCY = 6;
const DATA_JPEG = /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/;

/** The picture as a small JPEG data: URL (white behind transparent parts), or "" if it can't be read. */
async function thumbnailDataUrl(src: string): Promise<string> {
  if (!src) return "";
  try {
    const bitmap = await createImageBitmap(await fetchImageBlob(src));
    // Closed however drawing ends, to free its memory.
    try {
      const scale = Math.min(1, IMAGE_MAX_PX / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) return "";
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const url = canvas.toDataURL("image/jpeg", 0.8);
      return DATA_JPEG.test(url) ? url : "";
    } finally {
      bitmap.close();
    }
  } catch (err) {
    console.warn("PDF: picture not loaded", err);
    return "";
  }
}

/** Thumbnails for every src, a few at a time; the same src is loaded once. */
async function loadThumbnails(srcs: string[], onProgress?: (loaded: number, total: number) => void): Promise<Map<string, string>> {
  const unique = [...new Set(srcs.filter(Boolean))];
  const result = new Map<string, string>();
  let next = 0;
  let loaded = 0;
  onProgress?.(0, unique.length);
  const worker = async () => {
    while (next < unique.length) {
      const src = unique[next++];
      result.set(src, await thumbnailDataUrl(src));
      onProgress?.(++loaded, unique.length);
    }
  };
  await Promise.all(Array.from({ length: Math.min(IMAGE_CONCURRENCY, unique.length) }, worker));
  return result;
}

const CSS = `
  @page { size: A4 landscape; margin: 9mm; }
  * { box-sizing: border-box; }
  body { margin: 0; font-family: "Segoe UI", Arial, sans-serif; color: #111; font-size: 8pt; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  h1 { font-size: 15pt; margin: 0 0 1.5mm; }
  .facts { display: flex; flex-wrap: wrap; gap: 0.6mm 5mm; font-size: 8.5pt; margin-bottom: 1.5mm; }
  .facts b { color: #555; font-weight: 600; }
  .comments { font-size: 8.5pt; white-space: pre-wrap; border-inline-start: 1pt solid #999; padding-inline-start: 2mm; margin: 1mm 0 2mm; color: #333; }
  table { width: 100%; border-collapse: collapse; }
  thead { display: table-header-group; }
  th { text-align: start; font-size: 7pt; text-transform: uppercase; letter-spacing: .03em; color: #444; background: #eee; border-bottom: 1pt solid #333; padding: 1mm 1.2mm; }
  td { border-bottom: .4pt solid #ccc; padding: .8mm 1.2mm; vertical-align: middle; word-break: break-word; }
  tr { break-inside: avoid; page-break-inside: avoid; }
  td.row { color: #777; text-align: end; width: 6mm; }
  td.pic { width: 13mm; padding: .5mm 1mm; }
  td.pic img, td.pic .none { display: block; width: 11mm; height: 11mm; object-fit: contain; border: .4pt solid #ddd; border-radius: 1mm; }
  td.code { font-family: Consolas, monospace; white-space: nowrap; }
  td.name { font-weight: 600; font-size: 8.5pt; }
  th.qty, td.qty { text-align: center; }
  td.qty { font-weight: 700; font-size: 10pt; }
  td.num { white-space: nowrap; }
  td.text { color: #333; max-width: 45mm; }
  .dash { color: #aaa; }
  th.done, td.done { width: 8mm; text-align: center; }
  td.done span { display: inline-block; width: 4mm; height: 4mm; border: .8pt solid #333; border-radius: .6mm; }
`;

const KINDS = new Set(["code", "name", "qty", "num", "text"]);
const kindClass = (kind: PdfColumn["kind"]) => (kind && KINDS.has(kind) ? kind : "text");

/** A cell's text, or a dash when empty. Codes stay left-to-right inside Hebrew. */
function cell(value: string, kind: PdfColumn["kind"]): string {
  const text = String(value ?? "").trim();
  if (!text) return `<span class="dash">—</span>`;
  return kind === "code" ? `<bdi dir="ltr">${escapeHtml(text)}</bdi>` : `<bdi>${escapeHtml(text)}</bdi>`;
}

/** The document's HTML (exported for its test: every value escaped, no links, no outside addresses). */
export function workOrderPdfHtml(options: Omit<WorkOrderPdfOptions, "onProgress">, thumbnails: Map<string, string>): string {
  const { t } = strings;
  const facts = options.facts
    .filter((f) => String(f.value ?? "").trim())
    .map((f) => `<span><b>${escapeHtml(f.label)}:</b> <bdi>${escapeHtml(String(f.value).trim())}</bdi></span>`)
    .join("");
  const head = options.columns.map((c) => `<th class="${kindClass(c.kind)}">${escapeHtml(c.label)}</th>`).join("");
  const body = options.rows
    .map((row, i) => {
      const img = thumbnails.get(row.imageSrc) ?? "";
      const pic = DATA_JPEG.test(img) ? `<img src="${img}" alt="">` : `<span class="none"></span>`;
      const cells = options.columns.map((c, j) => `<td class="${kindClass(c.kind)}">${cell(row.cells[j] ?? "", c.kind)}</td>`).join("");
      return `<tr><td class="row">${i + 1}</td><td class="pic">${pic}</td>${cells}<td class="done"><span></span></td></tr>`;
    })
    .join("\n");
  const comments = options.comments?.trim();
  return frameDocument({
    dir: isRtl() ? "rtl" : "ltr",
    lang: getLanguage(),
    title: options.title,
    css: CSS,
    body: `
  <h1><bdi>${escapeHtml(options.title)}</bdi></h1>
  <div class="facts">${facts}</div>
  ${comments ? `<div class="comments"><bdi>${escapeHtml(comments)}</bdi></div>` : ""}
  <table>
    <thead><tr><th class="row">#</th><th class="pic">${escapeHtml(t("pdfImage"))}</th>${head}<th class="done">${escapeHtml(t("pdfDone"))}</th></tr></thead>
    <tbody>
${body}
    </tbody>
  </table>`,
  });
}

/** Loads the pictures, then opens the print dialog with the work order. */
export async function printWorkOrderPdf(options: WorkOrderPdfOptions): Promise<void> {
  const thumbnails = await loadThumbnails(options.rows.map((r) => r.imageSrc), options.onProgress);
  await printInFrame(workOrderPdfHtml(options, thumbnails), options.title);
}
