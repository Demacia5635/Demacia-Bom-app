/**
 * Table columns the BOM page and the work-order page share: the link that
 * opens a row in Onshape, and the STL / Parasolid downloads (files saved in
 * Google Drive on publish; no Onshape fallback).
 */
import type { ColumnConfig, RowData } from "../../../shared/table/Table";
import { downloadDriveFile } from "../../../shared/util/api/ApiService";
import { openOnshape, safeOnshapeUrl } from "../../../shared/util/misc/openExternal";
import { driveFileIdFromSrc } from "../../../shared/util/parts/driveLinks";
import { strings } from "./partColumns.strings";

const { t } = strings;

interface FileRow {
  name?: string;
  exportSTL?: string;
  exportParasolid?: string;
}

/** A button opening the row's Onshape page (https on onshape.com only); disabled when `url` gives none or an unsafe one. */
export function cadLinkColumn<Row extends RowData>(options: { label: string; buttonText: string; url: (row: Row) => string | undefined }): ColumnConfig<Row> {
  return {
    key: "onshapeURL",
    label: options.label,
    type: "button",
    buttonText: options.buttonText,
    isDisabled: (row: Row) => !safeOnshapeUrl(options.url(row)),
    onButtonClick: (row: Row) => {
      const url = options.url(row);
      if (url) openOnshape(url);
    },
  };
}

/**
 * "Export STL" and "Export Parasolid" downloads; `blocked` rows (e.g. sub-assemblies) never download.
 * `stlName`: the STL's file name, when not "<name>.stl" (the work order adds the quantity).
 */
export function fileDownloadColumns<Row extends RowData & FileRow>(
  blocked: (row: Row) => boolean = () => false,
  stlName?: (row: Row) => string,
): ColumnConfig<Row>[] {
  const fileName = (row: Row, extension: string) =>
    extension === "stl" && stlName ? stlName(row) : `${row.name || "part"}.${extension}`;
  const column = (key: "exportSTL" | "exportParasolid", label: string, extension: string): ColumnConfig<Row> => ({
    key,
    label,
    type: "button",
    buttonText: t("download"),
    isDisabled: (row: Row) => blocked(row) || !row[key],
    onButtonClick: (row: Row) => {
      const fileId = row[key];
      if (blocked(row) || !fileId) return;
      void downloadDriveFile(fileId, fileName(row, extension));
    },
  });
  return [column("exportSTL", t("exportStl"), "stl"), column("exportParasolid", t("exportParasolid"), "x_t")];
}

/**
 * The Drive file behind a right-clicked cell, for the row menu's "Open … in
 * Google Drive": the image (Avatar), STL or Parasolid. `fileId` is null (the
 * item greyed out) when the row has none; null for other columns.
 */
export function driveFileOfCell<Row extends FileRow & { avatar?: string }>(
  colKey: string | undefined,
  row: Row,
  blocked: (row: Row) => boolean = () => false,
): { label: string; fileId: string | null } | null {
  if (colKey === "avatar") return { label: t("image"), fileId: driveFileIdFromSrc(row.avatar) };
  if (colKey === "exportSTL") return { label: "STL", fileId: blocked(row) ? null : row.exportSTL || null };
  if (colKey === "exportParasolid") return { label: "Parasolid", fileId: blocked(row) ? null : row.exportParasolid || null };
  return null;
}
