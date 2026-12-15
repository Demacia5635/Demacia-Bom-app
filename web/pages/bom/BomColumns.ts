import type { ColumnConfig } from "../../../shared/table/Table";
import { cadLinkColumn, fileDownloadColumns } from "../shared/partColumns";
import type BomTableRow from "../../../shared/util/misc/bomTableRow";
import { isReadOnlyBomRow } from "../../../shared/util/misc/bomTableRow";
import { onshapeLinkFor } from "../../util/onshapeLink";
import { fillIn } from "../../../shared/i18n/language";
import { strings } from "./bom.strings";
import { STANDARD_PART_ENGINEER } from "../../util/standardItems";

type Translate = typeof strings.t;

/** English whatever the language (the CSV export's headers stay English, like the work order's). */
export const englishT: Translate = (key, vars) => fillIn(strings.en[key], vars);

/** The BOM table's columns, labelled in the language now (build again when it changes); `t` for another language. */
export function buildBomColumns(t: Translate = strings.t): ColumnConfig<BomTableRow>[] {
  return [
    { key: "avatar", label: t("colAvatar"), type: "image", isDisabled: isReadOnlyBomRow },
    { key: "name", label: t("colName"), type: "string", isDisabled: isReadOnlyBomRow },
    // Shown by the "Show size" checkbox (BomDetailsPage); saved by Publish BOM.
    { key: "size", label: t("colSize"), type: "string", isDisabled: () => true },
    { key: "description", label: t("colDescription"), type: "string", isDisabled: isReadOnlyBomRow },
    { key: "catalogNumber", label: t("colCatalog"), type: "string", isDisabled: isReadOnlyBomRow },
    // Kept by the server (raised on each change); "—" for standard parts.
    { key: "revision", label: t("colRevision"), type: "string", isDisabled: () => true },
    // Bought items store the engineer "Standard Part": shown as "Standard Item" / "פריט סטנדרטי".
    { key: "engineer", label: t("colEngineer"), type: "string", isDisabled: isReadOnlyBomRow, display: (v) => (v === STANDARD_PART_ENGINEER ? t("standardItemEngineer") : v) },
    { key: "quantity", label: t("colQuantity"), type: "number", isDisabled: () => true },
    { key: "material", label: t("colMaterial"), type: "string", isDisabled: isReadOnlyBomRow },
    // From Onshape only (saved by Publish BOM), like size: never edited here. 0 means not set: shown as "—".
    { key: "mass", label: t("colMass"), type: "number", isDisabled: () => true, blankZero: true, placeholder: () => "—" },
    { key: "price", label: t("colPrice"), type: "number", isDisabled: isReadOnlyBomRow, blankZero: true, placeholder: () => "—" },
    { key: "comments", label: t("colComments"), type: "string", isDisabled: isReadOnlyBomRow },

    // No link for Standard Content or items marked standard; the same rule as the
    // work order and Part Portal (onshapeLinkFor).
    cadLinkColumn<BomTableRow>({ label: t("colLinks"), buttonText: t("openOnshape"), url: (row) => onshapeLinkFor(row) ?? undefined }),
    // Sub-assemblies have no files of their own.
    ...fileDownloadColumns<BomTableRow>((row) => !!row.isSubAssembly),
  ];
}

/** The columns in the language at load time (keys and rules; the page builds its own with buildBomColumns). */
const BomColumns: ColumnConfig<BomTableRow>[] = buildBomColumns();

export default BomColumns;
