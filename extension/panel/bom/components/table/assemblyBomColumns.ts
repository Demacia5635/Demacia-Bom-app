import type { ColumnConfig } from "../../../../../shared/table/Table";
import type AssemblyBomRow from "../../models/assemblyBomRow";
import { openExternal } from "../../../../../shared/util/misc/openExternal";
// Not editable: Standard Content (bolts, nuts...) and vendor parts, which come
// from outside, and parts marked standard here (bought, locked like screws).
import { FILLED_FROM_NAME_NOTE, isFilledFromName, isLockedRow } from "../../rows/rowRules";
import { tBomUi as t } from "../../../i18n/texts/bomComponents";

/** Why a cell's value would stop a work order, if it would. */
type CellProblem = (row: AssemblyBomRow, key: string) => string | undefined;

/**
 * Columns of the BOM table in the Chrome extension. Edits stay in the browser
 * until Publish BOM. NOTE: for `type: 'button'` columns, Table.tsx enables the
 * button from the truthiness of `row[col.key]` itself.
 * `cellProblem` marks values that would stop a work order (read on every render).
 * `defaultEngineer` is shown greyed in the empty engineer cell of an item not
 * in the database yet: what Publish BOM writes there.
 * `showSize` adds the read-only Size column (bounding box) after Name.
 * Labels are in the language at build time: build them again when it changes.
 */
export default function buildAssemblyBomColumns(
  cellProblem?: CellProblem,
  defaultEngineer = "",
  showSize = false,
  /** "↺" on an edited row: puts its cells back to their saved (or loaded) values. */
  onRevertRow?: (row: AssemblyBomRow) => void,
  /** A note on the Name cell, on hover (a mirrored copy waiting for an answer). */
  nameNote?: (row: AssemblyBomRow) => string | undefined
): ColumnConfig[] {
  /** Editable column: disabled for Standard Content, marked while it has an unpublished change. */
  const editable = (key: string, label: string, type: "string" | "number"): ColumnConfig => ({
    key,
    label,
    type,
    isDisabled: isLockedRow,
    isModified: (row: AssemblyBomRow) => !!row.modified?.includes(key),
    problem: cellProblem ? (row: AssemblyBomRow) => cellProblem(row, key) : undefined,
  });

  return [
    // Narrow: it's a 32 px picture, and it's one of the two frozen columns.
    { key: "avatar", label: t("colAvatar"), type: "image", width: 56, isDisabled: isLockedRow },
    { ...editable("name", t("colName"), "string"), cellTitle: nameNote },
    // Shown only on edited rows (bomPage.css hides the disabled ones).
    ...(onRevertRow
      ? [
          {
            key: "revert",
            label: t("colRevert"),
            type: "button",
            buttonText: t("colRevertButton"),
            buttonTitle: t("colRevertTitle"),
            width: 92,
            isDisabled: (row: AssemblyBomRow) => !row.modified?.length,
            onButtonClick: onRevertRow,
          } satisfies ColumnConfig,
        ]
      : []),
    // Parts named only by catalog number (spacers...) can be told apart by size.
    ...(showSize ? [{ key: "size", label: t("colSize"), type: "string", isDisabled: () => true } satisfies ColumnConfig] : []),
    editable("description", t("colDescription"), "string"),
    {
      ...editable("catalogNumber", t("colCatalogNo"), "string"),
      // Filled from the name (not typed): said on hover, so it isn't taken for the user's own edit.
      cellTitle: (row: AssemblyBomRow) => (isFilledFromName(row) ? FILLED_FROM_NAME_NOTE : undefined),
    },
    // Set by the server when a publish changes the part's data: read-only here.
    {
      key: "revision",
      label: t("colRevision"),
      type: "string",
      isDisabled: () => true,
      // "new" (not in the database yet, rowRules revisionLabel) is row data: only its shown text is translated.
      display: (v: string) => (v === "new" ? t("revisionNew") : v),
    },
    {
      ...editable("engineer", t("colEngineer"), "string"),
      // Only items not in the database yet get the default engineer on Publish.
      placeholder: (row: AssemblyBomRow) =>
        isLockedRow(row) || row.source === "db" ? undefined : defaultEngineer || undefined,
    },
    // Must stay read-only: Table writes an edit to every row with the same id,
    // and rows of an item used in several places share an id but each has its
    // own quantity (how many under that parent).
    { key: "quantity", label: t("colQuantity"), type: "number", isDisabled: () => true },
    editable("material", t("colMaterial"), "string"),
    // Mass is computed by Onshape from geometry + material - never user-settable.
    { key: "mass", label: t("colMass"), type: "number", isDisabled: () => true },
    editable("price", t("colPrice"), "number"),
    editable("comments", t("colComments"), "string"),
    {
      key: "onshapeURL",
      label: t("colLinks"),
      type: "button",
      buttonText: t("colOpenOnshape"),
      isDisabled: isLockedRow,
      onButtonClick: (row: AssemblyBomRow) => {
        openExternal(row.onshapeURL);
      },
    },
    // Which files Publish BOM keeps for each part (unticking deletes the file on
    // publish). Defaults come from the material. Downloads are on the website.
    {
      key: "wantStl",
      label: "STL",
      type: "boolean",
      isDisabled: (row: AssemblyBomRow) => row.isAssembly || isLockedRow(row),
      isModified: (row: AssemblyBomRow) => !!row.modified?.includes("wantStl"),
    },
    {
      key: "wantParasolid",
      label: "Parasolid",
      type: "boolean",
      isDisabled: (row: AssemblyBomRow) => row.isAssembly || isLockedRow(row),
      isModified: (row: AssemblyBomRow) => !!row.modified?.includes("wantParasolid"),
    },
    // Bought rather than made (a bearing, a motor...): locked like Standard
    // Content, no files; a sub-assembly becomes one item (its insides stay
    // under it, locked, and aren't published). Saved on Publish BOM. Onshape
    // Standard Content already is; vendor parts and sub-assemblies are always
    // marked (ticked, locked).
    {
      key: "markedStandard",
      label: t("colStandardPart"),
      type: "boolean",
      isDisabled: (row: AssemblyBomRow) => row.vendor !== "" || !!row.isStandardContent || !!row.insideBought,
      isModified: (row: AssemblyBomRow) => !!row.modified?.includes("markedStandard"),
      // Ticked on load as a mirrored copy of a bought item (mirrorCopies.ts): said on hover until published or unticked.
      cellTitle: (row: AssemblyBomRow) =>
        row.markedStandardFromMirror && row.markedStandard && row.modified?.includes("markedStandard") ? t("mirrorMarkedStandard") : undefined,
    },
  ];
}
