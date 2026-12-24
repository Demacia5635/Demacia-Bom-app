import type { ColumnConfig } from "../../../shared/table/Table";
import { cadLinkColumn, fileDownloadColumns } from "../shared/partColumns";
import type BomTableRow from "../../../shared/util/misc/bomTableRow";
import { onshapeLinkFor } from "../../util/onshapeLink";
import { fillIn } from "../../../shared/i18n/language";
import { strings } from "./bom.strings";
import { designerText } from "../../../shared/util/parts/designer.strings";
import { partTypeLabel, strings as partTypeStrings } from "../../util/partTypeLabel";
import { isPartType } from "../../../shared/util/parts/partType";

type Translate = typeof strings.t;

/** English whatever the language (the CSV export's headers stay English, like the work order's). */
export const englishT: Translate = (key, vars) => fillIn(strings.en[key], vars);

/**
 * The Part type column (#44) comes with its data in the next step; until then
 * it's left out. Its place is right after Quantity (#45).
 */

const locked = () => true;
/** A part's comments are the only cell the website changes (#42); a sub-assembly row is the BOM's, not a part's. */
const commentsLocked = (row: BomTableRow) => !!row.isSubAssembly;

/**
 * The BOM table's columns (#45), labelled in the language now (build again
 * when it changes); `t` for another language. Everything is read-only except
 * Comments. `quantity: false` leaves Quantity out (the Item Master's table, #49).
 */
export function buildBomColumns(t: Translate = strings.t, { quantity = true }: { quantity?: boolean } = {}): ColumnConfig<BomTableRow>[] {
  const columns: (ColumnConfig<BomTableRow> | false)[] = [
    { key: "avatar", label: t("colAvatar"), type: "image", isDisabled: locked },
    { key: "catalogNumber", label: t("colCatalog"), type: "string", isDisabled: locked },
    // Kept by the server (raised on each change); "—" for standard parts.
    { key: "revision", label: t("colRevision"), type: "string", isDisabled: locked },
    { key: "name", label: t("colName"), type: "string", isDisabled: locked },
    quantity && { key: "quantity", label: t("colQuantity"), type: "number", isDisabled: locked },
    // Shown only (#44): picked in the extension. In the language of `t` (English for the CSV).
    { key: "partType", label: t("colPartType"), type: "string", isDisabled: locked,
      display: (v) => (isPartType(v) ? partTypeLabel(v, t === englishT ? (k) => partTypeStrings.en[k] : undefined) : String(v ?? "")) },
    // Shown only (designerText): a purchased item's producer, "Standard Item" for a standard one,
    // else the saved designer. English with englishT (the CSV).
    { key: "engineer", label: t("colEngineer"), type: "string", isDisabled: locked, shown: (row) => designerText(row, t === englishT) },
    { key: "material", label: t("colMaterial"), type: "string", isDisabled: locked },
    // From Onshape only (saved by Publish BOM). 0 means not set: shown as "—".
    { key: "mass", label: t("colMass"), type: "number", isDisabled: locked, blankZero: true, placeholder: () => "—" },
    { key: "comments", label: t("colComments"), type: "string", isDisabled: commentsLocked },
    // No link for Standard Content or items marked standard; the same rule as the
    // work order and Part Portal (onshapeLinkFor).
    cadLinkColumn<BomTableRow>({ label: t("colLinks"), buttonText: t("openOnshape"), url: (row) => onshapeLinkFor(row) ?? undefined }),
    // Sub-assemblies have no files of their own.
    ...fileDownloadColumns<BomTableRow>((row) => !!row.isSubAssembly),
  ];
  return columns.filter((c): c is ColumnConfig<BomTableRow> => !!c);
}

/** The columns in the language at load time (keys and rules; the page builds its own with buildBomColumns). */
const BomColumns: ColumnConfig<BomTableRow>[] = buildBomColumns();

export default BomColumns;
