import { isBoughtType } from "../../../../shared/util/parts/partType";
import type { ColumnConfig } from "../../../../shared/table/Table";
import { cadLinkColumn, fileDownloadColumns } from "../../shared/partColumns";
import type WorkOrderTableRow from "./WorkOrderTableRow";
import { workOrderFileName } from "../export/filesZip";
import { isPurchasedPart } from "../../../../shared/util/misc/models";
import { BOUGHT_STATUSES, MADE_STATUSES, MANUFACTURING_METHODS, optionLabel, PRIORITIES, valueColour } from "./workOrderOptions";
import { englishOptionLabel } from "../../../../shared/util/workOrders/workOrders.strings";
import { designerText } from "../../../../shared/util/parts/designer.strings";

/** A work-order row's Designer text: the row holds the saved designer under `designer`. */
export const designerOfRow = (row: WorkOrderTableRow, english = false) => designerText({ ...row, engineer: row.designer }, english);
import { strings } from "../workOrder.strings";
import { fillIn } from "../../../../shared/i18n/language";
import { isPurchasedRow } from "../filters/useWorkOrderFilters";
import { onshapeLinkFor } from "../../../util/onshapeLink";

/**
 * Bought items (part type Standard or Purchased, #44): the method is fixed
 * ("Purchased"); the status can be set like any part's.
 */
const isStandardRow = (row: WorkOrderTableRow) => isBoughtType(row);

type Translate = typeof strings.t;

/**
 * The work order's columns, labelled in the language now (call it again when
 * the language changes; the keys never change). `t`: another translator, e.g.
 * English for a CSV file's header. Status, method and priority keep their
 * stored values; `display` shows them in the language picked (optionLabel; English
 * with englishT).
 * Avatar and name come first: the table freezes the first two columns.
 */
export function workOrderColumns(t: Translate = strings.t): ColumnConfig<WorkOrderTableRow>[] {
    // English columns (the CSV file) show the choices in English too, not in the page's language.
    const label = t === englishT ? englishOptionLabel : optionLabel;
    return [
        { key: "avatar", label: t("colAvatar"), type: "image", isDisabled: isPurchasedPart },
        // Name, catalogue number and quantity come from the BOM: not changed here.
        { key: "name", label: t("colName"), type: "string", isDisabled: () => true },
        // The part's designer, from the part record: shown only (it's changed in Onshape / Publish BOM).
        // A purchased item's producer, "Standard Item" for a standard one (designerText); English with englishT.
        { key: "designer", label: t("colDesigner"), type: "string", isDisabled: () => true, shown: (row) => designerOfRow(row, t === englishT) },
        // Shown by the "Show size" checkbox (WorkOrderDetailsPage); saved by Publish BOM.
        { key: "size", label: t("colSize"), type: "string", isDisabled: () => true },
        { key: "lastUpadte", label: t("colLastUpdated"), type: "string", isDisabled: () => true },
        { key: "productionMakingOwner", label: t("colOwner"), type: "string" },
        { key: "catalogNumber", label: t("colCatalogNumber"), type: "string", isDisabled: () => true }, // Read-only
        // The part's revision, kept by the server; "—" for standard parts.
        { key: "revision", label: t("colRevision"), type: "string", isDisabled: () => true },
        { key: "quantityTotal", label: t("colQuantity"), type: "number", isDisabled: () => true },
        {
            key: "statusCode",
            label: t("colStatus"),
            type: "select",
            valueClass: valueColour,
            display: label,
            options: MADE_STATUSES,
            // A bought item (isPurchasedRow) has its own list: Untracked / To buy /
            // Finished. Its status never counts towards the made / finished progress.
            rowOptions: (row: WorkOrderTableRow) => (isPurchasedRow(row) ? BOUGHT_STATUSES : MADE_STATUSES),
        },
        { key: "approxArrivalDate", label: t("colArrival"), type: "string" },
        {
            key: "manufacturingMethod",
            label: t("colMethod"),
            type: "select",
            valueClass: valueColour,
            display: label,
            options: MANUFACTURING_METHODS,
            // Standard items are always "Purchased".
            isDisabled: isStandardRow,
        },
        { key: "material", label: t("colMaterial"), type: "string", isDisabled: () => true }, // Read-only
        {
            key: "Priority",
            label: t("colPriority"),
            type: "select",
            valueClass: valueColour,
            display: label,
            options: PRIORITIES,
        },
        { key: "comments", label: t("colComments"), type: "string", isDisabled: () => true }, // Read-only
        // Parts cut in one CNC run share one Links cell (merged, like Excel).
        { key: "links", label: t("colLinks"), type: "string", mergeKey: (row: WorkOrderTableRow) => row.cncGroupID },

        // Actions / Links at the end
        // The same Onshape link rule as the BOM table and Part Portal (onshapeLinkFor).
        cadLinkColumn<WorkOrderTableRow>({ label: t("colCadLink"), buttonText: t("openCad"), url: (row) => onshapeLinkFor(row) ?? undefined }),
        // A file's name carries the line's quantity when it's more than one (#58).
        ...fileDownloadColumns<WorkOrderTableRow>(undefined, (row, extension) => workOrderFileName(row.name, row.quantityTotal, extension)),
    ];
}

/** English column texts (a CSV file's header stays English). */
export const englishT: Translate = (key, vars) => fillIn(strings.en[key], vars);

/**
 * The columns as built when this file loads, for code that reads only their
 * keys and rules (tests). Pages call workOrderColumns(), which follows the language.
 */
const WorkOrderColumns: ColumnConfig<WorkOrderTableRow>[] = workOrderColumns();

export default WorkOrderColumns;
