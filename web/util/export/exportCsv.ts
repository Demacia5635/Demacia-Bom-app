import { shownText } from "../../../shared/table/cellGrid";
import type { ColumnConfig, RowData } from "../../../shared/table/Table";

/**
 * A CSV field: quoted when it holds a comma, quote or line break. Text that
 * starts with = + - @ TAB or CR gets a leading ' so Excel / Sheets show it
 * as text instead of running it as a formula (OWASP CSV injection). Real
 * numbers (quantities) stay plain numbers.
 */
export function csvField(value: unknown): string {
  let text = value == null ? "" : String(value);
  if (typeof value === "string" && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * A cell's value for the CSV: what the table shows (shownText: a part type's
 * label, not its stored key; in the site's language), "" for an empty cell.
 * A number the column shows as it is stays a number; a tick is TRUE / FALSE.
 */
export function csvCellValue<T extends RowData>(col: ColumnConfig<T>, row: T): unknown {
  const value = (row as unknown as Record<string, unknown>)[col.key];
  if (col.type === "boolean") return value ? "TRUE" : "FALSE";
  const shown = shownText(col, value, row);
  if (shown !== "" && col.type === "number" && !col.display && typeof value === "number") return value;
  return shown;
}

/**
 * Downloads a CSV of a Table as shown (QW9): the rows in the order and with
 * the filter the table shows, the columns visible and in their order (from
 * the header's data-col-key), each cell as the table shows it (csvCellValue). Button and image columns are left out. UTF-8
 * with a BOM and CRLF, so Excel opens it with Hebrew intact.
 */
export function downloadTableCsv<T extends RowData>(
  tableArea: HTMLElement,
  columns: ColumnConfig<T>[],
  rowOf: (tr: Element) => T | undefined,
  filename: string
): number {
  const byKey = new Map(columns.map((c) => [c.key, c] as const));
  const shownColumns = Array.from(tableArea.querySelectorAll("thead th[data-col-key]"))
    .map((th) => byKey.get(th.getAttribute("data-col-key") ?? ""))
    .filter((c): c is ColumnConfig<T> => !!c && c.type !== "button" && c.type !== "image");
  const rows = Array.from(tableArea.querySelectorAll("tbody tr[data-row-id]"))
    .map(rowOf)
    .filter((r): r is T => !!r);

  const lines = [
    shownColumns.map((c) => csvField(c.label)).join(","),
    ...rows.map((row) => shownColumns.map((c) => csvField(csvCellValue(c, row))).join(",")),
  ];
  const blob = new Blob(["\uFEFF" + lines.join("\r\n") + "\r\n"], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return rows.length;
}

/** A file name from a title: letters, digits, Hebrew, spaces, - and _ kept. */
export function safeFileName(title: string, extension: string): string {
  const base = title.replace(/[^\p{L}\p{N} _-]+/gu, " ").trim().replace(/\s+/g, " ") || "export";
  return `${base}.${extension}`;
}
