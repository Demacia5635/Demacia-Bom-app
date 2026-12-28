import { isBoughtType } from "../../../shared/util/parts/partType";
import { errorNote, showErrorToast } from "../../util/errorToast";
import { useEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { fetchFromApi } from "../../../shared/util/api/ApiService";
import Table, { type TableApi } from "../../../shared/table/Table";
import { designerOfRow, englishT, workOrderColumns } from "./table/WorkOrderColumns";
import { readOnlyColumns } from "./table/readOnlyColumns";
import type WorkOrderTableRow from "./table/WorkOrderTableRow";
import type { BomModel, PartModel, WorkOrderModel } from "../../../shared/util/misc/models";
import WorkOrderDataUI from "./WorkOrderDataUI";
import { recordTitle, useDocumentTitle } from "../../hooks/useDocumentTitle";
import PartPortal from "../parts/searchParts/PartPortal";
import SubAssemblySummary from "../bom/SubAssemblySummary";
import { partDisplayName } from "../../util/partDisplayName";
import { readShowSize, writeShowSize } from "../../../shared/util/parts/partSize";
import { cncMaterial, cncProblemText, isCncCandidate, largestSharingGroup, materialHint, mmText, partSides, sizeUnknownHint, toCncGroups } from "./cnc/cncGroups";
import ImageLightbox from "../../../shared/components/ImageLightbox";
import RecordDialog from "../../components/RecordDialog";
import { useRowContextMenu } from "../../../shared/table/hooks/useRowContextMenu";
import { useDebouncedFieldSave } from "../../hooks/useDebouncedFieldSave";
import { useCncGroups } from "./cnc/useCncGroups";
import { isPurchasedRow, toggleIn, useWorkOrderFilters } from "./filters/useWorkOrderFilters";
import WorkOrderFilters from "./filters/WorkOrderFilters";
import { madeStatus } from "./table/workOrderOptions";
import { linkFinished } from "./table/finishedLink";
import { useWorkOrderPdfExport } from "./export/useWorkOrderPdfExport";
import { partListText } from "./export/copyPartList";
import RecordCardList, { CardViewToggle } from "../../components/RecordCardList";
import { usePhoneCards } from "../../hooks/usePhoneCards";
import WorkOrderCardChips from "./table/WorkOrderCardChips";
import BulkSetMenu from "./table/BulkSetMenu";
import { DriveMenuItem } from "../../components/DriveFileMenu";
import { driveFileOfCell } from "../shared/partColumns";
import { useWorkOrderRows } from "./table/useWorkOrderRows";
import ErrorBanner, { ErrorText } from "../../components/ErrorBanner";
import { useThemeClasses } from "../../hooks/useThemeClasses";
import { showToast } from "../../../shared/util/misc/toast";
import { usePartInAddress } from "../../hooks/usePartInAddress";
import SaveStatus from "../../components/SaveStatus";
import { SkeletonTable } from "../../components/Skeleton";
import { downloadTableCsv, safeFileName } from "../../util/export/exportCsv";
import { useFilesZipExport } from "./export/useFilesZipExport";
import { ZIP_KINDS, zipKindOfColumn } from "./export/filesZip";
import { revisionLabel } from "../../util/partRevision";
import { progressOfLines } from "../../util/workOrders/workOrderProgress";
import { SlidersHorizontal } from "lucide-react";
import { DeleteWorkOrderButton, DeletionBanner } from "./deletion/WorkOrderDeletionUI";
import { useWorkOrderDeletion } from "./deletion/useWorkOrderDeletion";
import { isWorkOrderDeletedError, saveRefusedDeleted } from "../../util/workOrders/workOrderDeletion";
import { isolate, useLanguage } from "../../../shared/i18n/language";
import { strings } from "./workOrder.strings";
import { rememberSerial, workOrderPath, workOrderTitle } from "../../util/workOrders/workOrderAddress";
import { filesColumn, useWorkOrderFiles } from "./files/useWorkOrderFiles";
import LineFilesDialog from "./files/LineFilesDialog";
import { lineTitle } from "../../util/workOrders/productionFiles";
import CardFilesButton from "./files/CardFilesButton";

/** The table columns without Size, for when "Show size" is off. */
const withoutSize = <C extends { key: string }>(columns: C[]): C[] => columns.filter((c) => c.key !== "size");


/** Columns saved to the work order's part entry (the rest come from the part / BOM). */
const SAVED_PART_FIELDS = [
    "statusCode",
    "Priority",
    "manufacturingMethod",
    "productionMakingOwner",
    "links",
    "approxArrivalDate",
] as const satisfies readonly (keyof WorkOrderTableRow)[];


/** `workOrderID`: the work order's id (WorkOrderAddress.tsx finds it from the number in the address). */
export default function WorkOrderDetailsPage({ workOrderID }: { workOrderID: string }) {
    const t = strings.useT();
    const language = useLanguage();
    const navigate = useNavigate();
    const location = useLocation();
    const theme = useThemeClasses();
    // The line's files (#40): G-code, pictures, drawings; a Files button per line opens them.
    const { files: woFiles, reload: reloadFiles } = useWorkOrderFiles(workOrderID);
    const [filesFor, setFilesFor] = useState<WorkOrderTableRow | null>(null);
    // The columns in the language picked (labels and shown values; keys and stored values never change),
    // with the Files column before Links (its counts follow the files).
    const columns = useMemo(() => {
        void language; // rebuilt when the language changes
        const base = workOrderColumns();
        const at = base.findIndex((c) => c.key === "links");
        const all = [...base.slice(0, at), filesColumn(woFiles, setFilesFor), ...base.slice(at)];
        return { all, withoutSize: withoutSize(all), readOnly: readOnlyColumns(all), readOnlyWithoutSize: readOnlyColumns(withoutSize(all)) };
    }, [language, woFiles]);

    // The work order and its rows from the live BOM (useWorkOrderRows.ts). Its
    // CNC groups go to useCncGroups (below, as it needs the rows) once loaded.
    const loadGroupsRef = useRef<(workOrder: WorkOrderModel) => void>(() => undefined);
    const { workOrderData, rows, setRows, loading, error, bomName, rowPartMapRef } = useWorkOrderRows(workOrderID, (wo) => {
        loadGroupsRef.current(wo);
        // Opened by its id (an old link) and it has a number now: the address moves to the number (#50).
        rememberSerial(wo);
        const path = workOrderPath(wo);
        if (location.pathname !== path) navigate(path + location.search, { replace: true });
    });

    // Waiting for deletion or deleted (M4): read-only, with a banner (WorkOrderDeletionUI).
    const { deletion, hidden, setDeletion, refresh: refreshDeletion } = useWorkOrderDeletion(workOrderData);
    // A save refused because someone deleted the order meanwhile (409 WORK_ORDER_DELETED):
    // say so once (several saves can fail together), then show the banner.
    const deletedNoticeAtRef = useRef(0);
    const onOrderDeleted = () => {
        if (Date.now() - deletedNoticeAtRef.current > 5000) showToast(saveRefusedDeleted(), "error");
        deletedNoticeAtRef.current = Date.now();
        refreshDeletion();
    };

    const [selectedPart, setSelectedPart] = useState<PartModel | null>(null);
    // ?part=<id> opens that part's Part Portal, and the address follows it (shareable link).
    usePartInAddress(selectedPart, setSelectedPart);
    // A bought sub-assembly's line without a part record: its summary, as on the BOM page.
    const [selectedSubBom, setSelectedSubBom] = useState<BomModel | null>(null);
    // Browser tab: "<assembly's name> - Work order 1042" (else its catalog number;
    // "Demacia PIM" until the work order has loaded).
    const assembly = bomName?.workOrderID === workOrderID ? bomName : null;
    useDocumentTitle(workOrderData ? recordTitle(workOrderTitle(workOrderData), assembly?.name, assembly?.catalogNumber) ?? workOrderTitle(workOrderData) : null);
    const { menu: contextMenu, openFor: openContextMenu, close: closeContextMenu } = useRowContextMenu<WorkOrderTableRow>();
    const [enlargedImageSrc, setEnlargedImageSrc] = useState<string | null>(null);
    const [lightboxImages, setLightboxImages] = useState<string[]>([]);

    /** Edits waiting to be saved, per row (merged until the save goes out). */
    const [saveError, setSaveError] = useState<string | null>(null);
    /** "Show size" checkbox, shared with the BOM page (remembered in this browser). */
    const [showSize, setShowSize] = useState(readShowSize);
    useEffect(() => writeShowSize(showSize), [showSize]);

    // ---- CNC groups: parts cut in one run, sharing one Links cell (useCncGroups.ts) ----
    const {
        cncGroups,
        setCncGroups,
        displayRows,
        mergeCheck,
        mergeSelection,
        setMergeSelection,
        groupSaving,
        mergeParts,
        removeFromGroup,
        queueGroupLinks,
        suggestions,
        unsizedCount,
    } = useCncGroups(workOrderID, rows, setSaveError, onOrderDeleted);
    useEffect(() => {
        loadGroupsRef.current = (wo) => setCncGroups(toCncGroups(wo?.cncGroups));
    }, [setCncGroups]);



    // Dropdown colours come from WorkOrderColumns (valueClass), set on every render.


    /**
     * Saves edits to the database like the BOM page: shortly after the last
     * change, but per part and only the fields that changed, so people editing
     * different parts of the same work order don't overwrite each other.
     */
    // Keyed by row; `name` only labels a failure message.
    const queueRowSave = useDebouncedFieldSave<{ updatedAt?: string } | null>({
        trackAs: "row",
        save: (rowId, changes) =>
            fetchFromApi<{ updatedAt?: string } | null>(
                `/db/workOrder/id/${encodeURIComponent(workOrderID!)}/part`,
                { method: "POST", body: JSON.stringify({ partID: rowPartMapRef.current.get(rowId), changes }) }
            ),
        // Last updated is the part's revision date, not this line's: a save leaves it as it is.
        onFailed: (rowId, err: any, name) => {
            console.error("Failed to save work order changes:", err);
            if (isWorkOrderDeletedError(err)) {
                onOrderDeleted();
                return;
            }
            setSaveError(errorNote(strings.t("couldntSaveChange", { name: isolate(name || rowPartMapRef.current.get(rowId) || "") }), err, "Saving a work-order change"));
        },
    });
    const queueSave = (rowId: string, changes: Record<string, unknown>, name?: string) => {
        if (!workOrderID || !rowPartMapRef.current.get(rowId)) return;
        queueRowSave(rowId, changes, name);
    };



    const handleTableDataChange = (newData: WorkOrderTableRow[]) => {
        // Read-only while waiting for deletion or deleted (the cells are locked too).
        if (hidden) return;
        const shownById = new Map(displayRows.map((r) => [r.id, r]));
        const ownById = new Map(rows.map((r) => [r.id, r]));
        const processedData = newData.map((newRow) => {
            const oldRow = shownById.get(newRow.id);
            const updated = { ...newRow };

            // A merged Links cell belongs to its group: saved there, and the
            // part keeps its own links (shown again if it leaves the group).
            if (updated.cncGroupID) {
                if (oldRow && updated.links !== oldRow.links) queueGroupLinks(updated.cncGroupID, updated.links);
                updated.links = ownById.get(updated.id)?.links ?? "";
                updated.cncGroupID = undefined;
            }

            if (oldRow) {
                // Parts made elsewhere or bought aren't tracked through manufacturing.
                if (oldRow.manufacturingMethod !== updated.manufacturingMethod && (updated.manufacturingMethod === 'Externally produced' || updated.manufacturingMethod === 'Purchased')) {
                    updated.statusCode = 'Untracked';
                } else if (isPurchasedRow(oldRow) && !isPurchasedRow(updated)) {
                    // Made again: from the bought list ("To buy" / "Finished") to the made one.
                    updated.statusCode = madeStatus(updated.statusCode);
                }

                // The finished status and priority "Finished" go together, both ways
                // (finishedLink.ts), so the finished counts follow at once.
                Object.assign(updated, linkFinished(oldRow, updated, isPurchasedRow(updated)));
            }

            return updated;
        });

        // Kept in their own (BOM) order: newData is in the shown order, with CNC
        // groups pulled together, and a part that later leaves its group should
        // go back to its place. No rows are added or removed here (no newRowFunction).
        const processedById = new Map(processedData.map((r) => [r.id, r]));
        setRows(rows.map((r) => processedById.get(r.id) ?? r));

        // Save what changed, part by part (expanding a row etc. saves nothing).
        const oldById = ownById;
        for (const row of processedData) {
            const old = oldById.get(row.id);
            if (!old) continue;
            const changes: Record<string, unknown> = {};
            for (const field of SAVED_PART_FIELDS) {
                if (row[field] !== old[field]) changes[field] = row[field];
            }
            if (Object.keys(changes).length > 0) queueSave(row.id, changes, row.name);
        }
    };

    /**
     * A part saved in Part Portal: its row shows the new name and catalog number,
     * and the new material / comments where the row showed the part's own (not
     * ones set in this work order).
     */
    const handlePartSaved = (saved: PartModel) => {
        const before = selectedPart;
        setRows((current) => current.map((r) => {
            if (r.partID !== saved.id) return r;
            return {
                ...r,
                name: partDisplayName(saved, saved.id),
                catalogNumber: saved.catalogNumber || "",
                revision: revisionLabel(saved),
                material: r.material === (before?.material || "") ? saved.material || "" : r.material,
                comments: r.comments === (before?.comments || "") ? saved.comments || "" : r.comments,
            };
        }));
    };

    /** The row a table <tr> shows (the Table tags each one with its row ID). */
    const rowFromElement = (tr: Element): WorkOrderTableRow | undefined => {
        const id = tr.getAttribute("data-row-id");
        return id ? rows.find((r) => r.id === id) : undefined;
    };

    // ---- Filters for the people making the parts (remembered in this browser) ----
    const filters = useWorkOrderFilters();
    // The header's totals (QW11); finished counts made and bought lines alike,
    // leaving "Untracked" ones out (workOrderProgress.ts, as the server counts it).
    const rowTotals = useMemo(() => ({
        parts: rows.length,
        quantity: rows.reduce((sum, r) => sum + (r.quantityTotal || 0), 0),
        progress: progressOfLines(rows),
    }), [rows]);
    const { rowFilter } = filters;
    // Phones: cards instead of the table (unless "Table view" was picked), in the
    // table's own order (CNC groups together), filtered like it.
    const phone = usePhoneCards();
    const cardRows = useMemo(() => (rowFilter ? displayRows.filter(rowFilter) : displayRows), [displayRows, rowFilter]);
    const shownCount = useMemo(() => (rowFilter ? rows.filter(rowFilter).length : rows.length), [rows, rowFilter]);
    /** Phones: the filter card stays closed behind a "Filters" button until opened. */
    const [filtersOpen, setFiltersOpen] = useState(false);
    const filtersActive = filters.describe().length;

    // ---- The work order as one compact PDF (#57): its details and the parts shown ----
    const { tableAreaRef, pdfProgress, exportPdf: handleExportPdf } = useWorkOrderPdfExport({
        rowFromElement,
        workOrder: workOrderData,
        assembly,
        totals: rowTotals,
        filterLines: filters.describe(),
        files: woFiles,
    });

    // ---- Every line's STL / Parasolid in one ZIP (#58): a button on the Export STL / Export Parasolid headers ----
    const { zipProgress, exportZip } = useFilesZipExport();
    const tableColumns = useMemo(() => {
        const name = workOrderTitle(workOrderData, true);
        const cols = hidden ? (showSize ? columns.readOnly : columns.readOnlyWithoutSize) : showSize ? columns.all : columns.withoutSize;
        return cols.map((col) => {
                const kind = zipKindOfColumn(col.key);
                if (!kind) return col;
                const label = t(kind === "stl" ? "exportAllStl" : "exportAllParasolid");
                const busy = zipProgress !== null;
                return {
                    ...col,
                    headerAction: {
                        label,
                        title: t("exportAllTitle", { label, kind: ZIP_KINDS[kind].label }),
                        onClick: () => void exportZip(kind, rows, name),
                        busy,
                        busyTitle: zipProgress ? t("exportingFiles", { kind: ZIP_KINDS[zipProgress.kind].label, done: zipProgress.done, total: zipProgress.total }) : undefined,
                    },
                };
            });
    }, [rows, workOrderData, zipProgress, hidden, showSize, columns, exportZip, t]);

    // The pictures of the rows as shown (filter and sort), for ← / → in the viewer.
    const shownImages = () =>
        [...new Set(Array.from(tableAreaRef.current?.querySelectorAll("tr[data-row-id]") ?? [])
            .map((tr) => rowFromElement(tr)?.avatar || "")
            .filter(Boolean))];

    // ---- Copy the shown parts as plain text (copyPartList.ts) ----
    const handleCopyList = async () => {
        // As the table shows them: filtered and in its sort order.
        const shownRows = Array.from(tableAreaRef.current?.querySelectorAll("[data-row-id]") ?? [])
            .map(rowFromElement)
            .filter((r): r is WorkOrderTableRow => !!r);
        if (shownRows.length === 0) {
            showToast(t("nothingToCopy"), "info");
            return;
        }
        const text = partListText(
            workOrderTitle(workOrderData, true),
            shownRows.map((r) => ({ catalogNumber: r.catalogNumber, name: r.name, quantity: r.quantityTotal }))
        );
        try {
            await navigator.clipboard.writeText(text);
            showToast(shownRows.length === 1 ? t("copiedOne") : t("copiedMany", { n: shownRows.length }), "success");
        } catch {
            showToast(t("copyBlocked"), "error");
        }
    };

    const handleTableClick = (e: React.MouseEvent<HTMLDivElement>) => {
        const target = e.target as HTMLElement;
        const cellEl = target.closest(".table-td, td");
        if (!cellEl) return;

        const trEl = cellEl.closest(".table-tr, tr");
        if (!trEl) return;

        // By ID: with sorting or filters the on-screen order isn't the order of `rows`.
        const clickedRow = rowFromElement(trEl);
        // By column, not position: columns can be dragged into another order,
        // and merged Links cells leave some rows with fewer cells.
        if (clickedRow && cellEl.getAttribute("data-col-key") === "avatar") {
            setLightboxImages(shownImages());
            setEnlargedImageSrc(clickedRow.avatar || "FAILED");
        }
    };

    const handleTableContextMenuCapture = (e: MouseEvent<HTMLDivElement>) => openContextMenu(e, rowFromElement);

    // The table's selected rows (cells, ranges, whole rows), so the right-click
    // menu can select all of them for a CNC merge at once.
    // The table's API: its right-click menu sets a column on all selected rows.
    const tableApiRef = useRef<TableApi | null>(null);
    /** How many rows are selected, when the right-clicked row is one of several. */
    const selectedCountFor = (row: WorkOrderTableRow): number => {
        const ids = selectedRowIds ? selectedRowIds.split(",") : [];
        return ids.length > 1 && ids.includes(row.id) ? ids.length : 0;
    };
    // Kept as one string of ids: the page re-renders only when the set of rows changes.
    const [selectedRowIds, setSelectedRowIds] = useState("");
    /**
     * The selected parts to offer for a CNC merge, when the right-clicked row
     * is one of several selected rows: those that could be cut on the CNC
     * (isCncCandidate: bought, lathed and printed parts are left out), and of
     * them the biggest set sharing a side of 10 mm or less (largestSharingGroup; parts of
     * unknown size are left out too). `leftOut` counts the CNC parts not offered.
     */
    const selectedPartsFor = (row: WorkOrderTableRow): { ids: string[]; side: number; leftOut: number } => {
        const ids = new Set(selectedRowIds ? selectedRowIds.split(",") : []);
        if (ids.size < 2 || !ids.has(row.id)) return { ids: [], side: 0, leftOut: 0 };
        const candidates = displayRows.filter((r) => ids.has(r.id) && r.partID && isCncCandidate(r));
        const group = largestSharingGroup(candidates);
        if (!group) return { ids: [], side: 0, leftOut: candidates.length };
        const picked = [...new Set(group.rows.map((r) => r.partID!))];
        return { ids: picked, side: group.side, leftOut: candidates.length - group.rows.length };
    };

    const handleShowPartData = async (row: WorkOrderTableRow) => {
        closeContextMenu();
        const partId = rowPartMapRef.current.get(row.id) || row.partID;
        if (!partId) return;

        try {
            const partData = await fetchFromApi<PartModel>(`/db/part/id/${encodeURIComponent(partId)}`);
            setSelectedPart(partData);
        } catch (err: any) {
            if (err?.statusCode === 404) {
                // A bought sub-assembly is listed by its BOM id (collectBomParts) and
                // may have no part record: show its summary instead.
                const subBom = await fetchFromApi<BomModel>(`/db/bom/id/${encodeURIComponent(partId)}`).catch(() => null);
                if (subBom) {
                    setSelectedSubBom(subBom);
                    return;
                }
                showToast(t("notSavedYet", { name: isolate(row.name || partId) }), "info");
                return;
            }
            console.error("Failed to fetch part data for modal portal", err);
            showErrorToast(t("couldntLoadPart", { name: isolate(row.name || partId) }), err, "Opening a part");
        }
    };


    // Can the parts picked for a merge (with a job one of them is in) share one CNC run?
    const mergeCheckResult = mergeCheck(mergeSelection);

    return (
        // One slim header and the table under it: the page fits the window and only the table scrolls.
        <div className={`p-3 sm:p-4 transition-colors duration-200 ${theme.page}`}>

            {workOrderData && (
                <WorkOrderDataUI
                    workOrder={workOrderData}
                    totals={loading ? undefined : rowTotals}
                    // Delete (M4) at the top, next to Open BOM; not on a hidden order.
                    deleteButton={!hidden && <DeleteWorkOrderButton workOrder={workOrderData} />}
                />
            )}
            {/* Under the title card: the note at the start, "Show size" at the end. */}
            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 mb-3">
                {/* Rows and quantities are built from the live BOM, not a snapshot (B9). Not on phones: the parts come first there. */}
                {!phone.narrow && (
                    <p className={`text-xs ${theme.textMuted}`}>
                        {t("bomNote")}
                    </p>
                )}
                <span className="ms-auto"><SaveStatus /></span>
                {/* Cards don't show sizes. */}
                <label className={`${phone.showCards ? "hidden" : "flex"} items-center gap-2 cursor-pointer text-sm ${theme.textLabel}`} title={t("showSizeTitle")}>
                    <input type="checkbox" checked={showSize} onChange={(e) => setShowSize(e.target.checked)} />
                    {t("showSize")}
                </label>
            </div>
            {workOrderData && deletion && <DeletionBanner workOrder={workOrderData} deletion={deletion} onChange={setDeletion} />}
            {error && (
                <ErrorBanner title={t("errorLoading")} className="mb-6 p-4 rounded-lg">
                    <ErrorText error={error} action="Error Loading Work Order Data" />
                </ErrorBanner>
            )}

            {saveError && (
                <ErrorBanner className="mb-4 p-3 rounded-lg text-sm" onDismiss={() => setSaveError(null)}>
                    {saveError}
                </ErrorBanner>
            )}

            {loading ? (
                <SkeletonTable label={t("loadingParts")} columns={9} />
            ) : workOrderData && !workOrderData.bomID ? (
                <div className={`p-8 text-center ${theme.textMuted}`}>{t("noAssembly")}</div>
            ) : (
                <>
                {/* Phones: one row right after the header (Filters, Copy list, Table view); the filter card opens from it. */}
                {rows.length > 0 && phone.narrow && (
                    <div className="mb-3 flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={() => setFiltersOpen((o) => !o)}
                            aria-expanded={filtersOpen}
                            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold ${filtersActive > 0 ? "border-blue-500 text-blue-500" : `${theme.border} ${theme.textValue}`}`}
                        >
                            <SlidersHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                            {filtersActive > 0 ? t("filtersCount", { n: filtersActive }) : t("filters")}
                        </button>
                        <button
                            type="button"
                            disabled={shownCount === 0}
                            onClick={() => void handleCopyList()}
                            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${theme.border} ${theme.textValue} disabled:opacity-50`}
                        >
                            {t("copyList")}
                        </button>
                        <span className="ms-auto">
                            <CardViewToggle tableView={phone.tableView} onChange={phone.setTableView} />
                        </span>
                        {filtersActive > 0 && <span className={`basis-full text-xs ${theme.textMuted}`}>{t("showingOf", { shown: shownCount, total: rows.length })}</span>}
                    </div>
                )}
                {rows.length > 0 && (!phone.narrow || filtersOpen) && (
                    <WorkOrderFilters rows={rows} filters={filters} shownCount={shownCount}>
                        <button
                            type="button"
                            disabled={shownCount === 0 || phone.showCards}
                            onClick={() => {
                                if (!tableAreaRef.current) return;
                                // The file's header stays English (an exported file).
                                const csvColumns = workOrderColumns(englishT);
                                downloadTableCsv(tableAreaRef.current, showSize ? csvColumns : withoutSize(csvColumns), rowFromElement, safeFileName(workOrderTitle(workOrderData, true), "csv"));
                            }}
                            title={t("exportCsvTitle")}
                            className={`rounded-lg border px-3 py-1 text-xs font-semibold ${theme.border} ${theme.textValue} hover:bg-zinc-500/10 disabled:opacity-50 disabled:cursor-default`}
                        >
                            {t("exportCsv")}
                        </button>
                        <button
                            type="button"
                            onClick={handleExportPdf}
                            disabled={pdfProgress !== null || shownCount === 0}
                            title={t("exportPdfTitle")}
                            className="rounded-lg bg-blue-600 px-3 py-1 font-semibold text-white hover:bg-blue-500 disabled:opacity-50 disabled:cursor-default"
                        >
                            {pdfProgress === null
                                ? t("exportPdf")
                                : pdfProgress.total > 0
                                    ? t("loadingImages", { loaded: pdfProgress.loaded, total: pdfProgress.total })
                                    : t("preparingPdf")}
                        </button>
                    </WorkOrderFilters>
                )}
                {/* Not on phones: merging is a right-click on a computer. */}
                {!phone.narrow && !hidden && rows.length > 0 && (suggestions.length > 0 || mergeSelection.length > 0 || cncGroups.length > 0 || unsizedCount > 0) && (
                    <div className={`mb-3 rounded-xl border p-3 space-y-1.5 text-xs ${theme.card}`}>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span
                                className={`font-semibold ${theme.textLabel}`}
                                title={t("cncMergeTitle")}
                            >
                                {t("cncMerge")}
                            </span>
                            <span className={theme.textLabel}>
                                {[
                                    cncGroups.length === 1 ? t("mergedJobsOne") : cncGroups.length > 1 ? t("mergedJobsMany", { n: cncGroups.length }) : "",
                                    t("rightClickHint"),
                                    unsizedCount === 1 ? t("unsizedOne") : unsizedCount > 1 ? t("unsizedMany", { n: unsizedCount }) : "",
                                ].filter(Boolean).join(" ")}
                            </span>
                        </div>
                        {suggestions.map((sug) => (
                            <div key={sug.label} className="flex flex-wrap items-center gap-2">
                                <button
                                    type="button"
                                    disabled={groupSaving}
                                    onClick={() => void mergeParts(sug.partIDs)}
                                    className="rounded-lg bg-blue-600 px-2.5 py-0.5 font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                                >
                                    {t("mergeN", { n: sug.partIDs.length })}
                                </button>
                                <span className="font-semibold"><bdi>{sug.label}</bdi>:</span>
                                <span className={theme.textLabel}>{sug.names.join(", ")}</span>
                            </div>
                        ))}
                        {mergeSelection.length > 0 && (
                            <div className="flex flex-wrap items-center gap-2">
                                <button
                                    type="button"
                                    disabled={groupSaving || !mergeCheckResult.ok}
                                    onClick={() => void mergeParts(mergeSelection)}
                                    className="rounded-lg bg-blue-600 px-2.5 py-0.5 font-semibold text-white hover:bg-blue-500 disabled:opacity-50"
                                    title={!("problem" in mergeCheckResult)
                                        ? t("mergeSelectedTitle", { side: isolate(mmText(mergeCheckResult.side)) })
                                        : cncProblemText(mergeCheckResult.problem)}
                                >
                                    {t("mergeSelected", { n: mergeSelection.length })}
                                </button>
                                <button type="button" onClick={() => setMergeSelection([])} className="font-semibold text-blue-500 hover:underline">
                                    {t("clear")}
                                </button>
                                <span className={theme.textLabel}>
                                    {rows.filter((r) => r.partID && mergeSelection.includes(r.partID)).map((r) => r.name).join(", ")}
                                </span>
                            </div>
                        )}
                    </div>
                )}
                {/* Phones have Copy list in the row under the header. */}
                {rows.length > 0 && !phone.narrow && (
                    <div className="mb-3 flex">
                        <button
                            type="button"
                            disabled={shownCount === 0}
                            onClick={() => void handleCopyList()}
                            title={t("copyListTitle")}
                            className={`rounded-lg border px-3 py-1 text-xs font-semibold ${theme.border} ${theme.textValue} hover:bg-zinc-500/10 disabled:opacity-50 disabled:cursor-default`}
                        >
                            {t("copyList")}
                        </button>
                    </div>
                )}
                <div
                    ref={tableAreaRef}
                    onClick={handleTableClick}
                    onContextMenuCapture={handleTableContextMenuCapture} 
                    className="relative cursor-pointer"
                >
                    {phone.showCards ? (
                        // Phones: one card per part (tap: Part Portal), with its status and priority.
                        <RecordCardList
                            rows={cardRows}
                            item={(row) => ({
                                id: row.id,
                                image: row.avatar,
                                name: row.name,
                                catalogNumber: row.catalogNumber,
                                revision: row.revision,
                                quantity: row.quantityTotal,
                                tag: isPurchasedRow(row) ? t("bought") : undefined,
                                detail: designerOfRow(row) ? t("cardDesigner", { name: isolate(designerOfRow(row)) }) : undefined,
                            })}
                            onOpen={(row) => void handleShowPartData(row)}
                            extra={(row) => (
                                <>
                                    <WorkOrderCardChips row={row} readOnly={hidden} onChange={(changes) => handleTableDataChange(displayRows.map((r) => (r.id === row.id ? { ...r, ...changes } : r)))} />
                                    <CardFilesButton row={row} files={woFiles} onOpen={setFilesFor} />
                                </>
                            )}
                            empty={rows.length === 0 ? t("noParts") : t("noMatch")}
                        />
                    ) : (
                    <Table
                        data={displayRows}
                        columnsData={tableColumns}
                        newRowFunction={undefined}
                        storageKey="work-order"
                        setData={handleTableDataChange}
                        // Like Excel's freeze panes: header row + avatar and name stay visible.
                        stickyHeader
                        frozenColumns={2}
                        rowFilter={rowFilter}
                        // Bought items (part type Standard or Purchased): a faint row tint.
                        rowTone={(row) => (isBoughtType(row) ? "standard" : undefined)}
                        onSelectionChange={(sel) => setSelectedRowIds(sel.map((r) => r.id).join(","))}
                        apiRef={tableApiRef}
                    />
                    )}

                    {contextMenu && (
                        <div
                            className="context-menu"
                            style={{ top: contextMenu.y, left: contextMenu.x }}
                            onClick={(e) => e.stopPropagation()}
                        >
                            <button
                                type="button"
                                onClick={() => handleShowPartData(contextMenu.row)}
                            >
                                {t("showPartData")}
                            </button>
                            {!hidden && selectedCountFor(contextMenu.row) > 1 && (
                                <BulkSetMenu
                                    count={selectedCountFor(contextMenu.row)}
                                    onSet={(key, value) => {
                                        closeContextMenu();
                                        tableApiRef.current?.setColumnOnSelection(key, value);
                                    }}
                                />
                            )}
                            {contextMenu.row.partID && !hidden && (() => {
                                const partID = contextMenu.row.partID!;
                                const selected = mergeSelection.includes(partID);
                                const inGroup = cncGroups.some((g) => g.partIDs.includes(partID));
                                const offer = selectedPartsFor(contextMenu.row);
                                const many = offer.ids;
                                const allPicked = many.length > 0 && many.every((p) => mergeSelection.includes(p));
                                // Why this part can't be picked for a merge, if it can't (it can still be unselected).
                                const cantPick = !cncMaterial(contextMenu.row.material) ? materialHint() : partSides(contextMenu.row.size) === null ? sizeUnknownHint() : null;
                                return (
                                    <>
                                        {many.length > 1 && (
                                            <button
                                                type="button"
                                                title={t(offer.leftOut === 0 ? "offerTitle" : offer.leftOut === 1 ? "offerTitleLeftOutOne" : "offerTitleLeftOutMany", { side: isolate(mmText(offer.side)), n: offer.leftOut })}
                                                onClick={() => {
                                                    setMergeSelection((list) => (allPicked ? list.filter((p) => !many.includes(p)) : [...new Set([...list, ...many])]));
                                                    closeContextMenu();
                                                }}
                                            >
                                                {t(allPicked ? "unselectMany" : "selectMany", { n: many.length })}
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            disabled={!selected && !!cantPick}
                                            title={!selected && cantPick ? cantPick : undefined}
                                            onClick={() => {
                                                setMergeSelection((list) => toggleIn(list, partID));
                                                closeContextMenu();
                                            }}
                                        >
                                            {selected ? t("unselectOne") : t("selectOne")}
                                        </button>
                                        {inGroup && (
                                            <button
                                                type="button"
                                                disabled={groupSaving}
                                                onClick={() => {
                                                    closeContextMenu();
                                                    void removeFromGroup(contextMenu.row);
                                                }}
                                            >
                                                {t("removeFromJob")}
                                            </button>
                                        )}
                                    </>
                                );
                            })()}
                            {(() => {
                                // On the image / STL / Parasolid cell: "Open … in Google Drive".
                                const file = driveFileOfCell(contextMenu.colKey, contextMenu.row);
                                return file && <DriveMenuItem label={file.label} fileId={file.fileId} onDone={closeContextMenu} />;
                            })()}
                        </div>
                    )}
                </div>
                </>
            )}

            {selectedSubBom && (
              <RecordDialog onClose={() => setSelectedSubBom(null)}>
                <SubAssemblySummary bom={selectedSubBom} />
              </RecordDialog>
            )}

            {filesFor?.partID && (
              <LineFilesDialog
                workOrderID={workOrderID}
                partID={filesFor.partID}
                title={lineTitle(filesFor.catalogNumber, filesFor.name)}
                files={woFiles}
                readOnly={hidden}
                onChanged={reloadFiles}
                onClose={() => setFilesFor(null)}
              />
            )}

            {selectedPart && (
              <RecordDialog onClose={() => setSelectedPart(null)}>
                <PartPortal key={selectedPart.id} part={selectedPart} onSaved={handlePartSaved} />
              </RecordDialog>
            )}

            <ImageLightbox src={enlargedImageSrc} images={lightboxImages} onClose={() => setEnlargedImageSrc(null)} />
        </div>
    );
}