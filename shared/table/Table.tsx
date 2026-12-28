import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useColumnResize } from "./hooks/useColumnResize";
import { CELL_PADDING, clearTableLayout, fitColumnWidths, isResizableColumn, minColumnWidth, userWidthOf, narrowFrozenWidths, readTableLayout, TREE_INDENT, treeColumnIndexOf, treeColumnMinWidth, writeTableLayout } from "./tableLayout";
import ProblemTip from "./ProblemTip";
import TableCell, { type HiddenBelow } from "./TableCell";
import { WarnIcon } from "./WarnIcon";
import { useProblemTip } from "./hooks/useProblemTip";
import { useColumnReorder } from "./hooks/useColumnReorder";
import { useStickyFit } from "./hooks/useStickyFit";
import { useSyncedHScroll } from "./hooks/useSyncedHScroll";
import { useColumnSnap } from "./hooks/useColumnSnap";
import { filterMatches, groupChildren, mergedCellSpans, renderKeys, sortSiblings, visibleRows } from "./visibleRows";
import { cellText, type CellPos } from "./cellGrid";
import { useGrid, type CellChange, type GridSelectionInfo } from "./grid/useGrid";
import HeaderMenu, { BLANK } from "./grid/HeaderMenu";
import StatusBar from "./grid/StatusBar";
import { strings } from "./table.strings";
import { isolate } from "../i18n/language";

/** What a page can ask of its Table (the apiRef prop), e.g. from its right-click menu. */
export interface TableApi {
    /**
     * Sets one column to a value on every selected row ("Set Status for N
     * selected"): checked per row (its own list), locked cells skipped, a
     * "Set 7, skipped 2 (locked)" note, one Ctrl+Z step. Returns the counts.
     */
    setColumnOnSelection: (key: string, text: string) => { set: number; locked: number; refused: number };
    /**
     * Opens the parents of these rows, selects the first and scrolls to it (as
     * a problem badge does). `flash`: the rows also light up briefly (about
     * 1.5 s; a still outline with reduced motion), e.g. to show where a row a
     * message names is.
     */
    reveal: (ids: string[], opts?: { flash?: boolean }) => void;
}

/** A row's mark (rowMark): a tint by `kind` ("copy", "original") and a small `tag` before its name. */
interface RowMark {
    kind: string;
    tag: string;
}

/** How long a revealed row lights up (TableApi.reveal's flash), in ms: the CSS animation's length. */
const FLASH_MS = 1500;

/** What a cell edit writes into its row. */
export type CellValue = string | number | boolean;

export interface RowData {
    id: string;
    parentId: string | null;
    isExpanded: boolean;
}

interface ContextMenuState {
    visible: boolean;
    x: number;
    y: number;
    columnIndex: number;
}

export type SortDirection = 'asc' | 'desc';

export interface SortConfig {
    key: string;
    direction: SortDirection;
}

/**
 * One column of a Table. `T` is the row type (pages pass theirs; left out,
 * rows are untyped, as the extension's columns are for now).
 */
export interface ColumnConfig<T extends RowData = any> {
    key: string;
    label: string;
    type: 'string' | 'number' | 'select' | 'boolean' | 'button' | 'image';
    /** Starting width in px (until the user resizes it); default: the table's defaultColWidth. */
    width?: number;
    buttonText?: string;
    /** A button's text for one row, instead of `buttonText` (e.g. "Files (3)"). */
    rowButtonText?: (row: T) => string;
    /** Extra class for one row's button (e.g. a warning tone). */
    rowButtonClass?: (row: T) => string | undefined;
    /** The button's tooltip (and accessible name), e.g. what an icon button does. */
    buttonTitle?: string;
    /**
     * A small download button in the column's header (e.g. "Export all STLs"):
     * it lives in the header, so it moves, resizes and hides with the column.
     * `label` is its accessible name; `title` its tooltip; while `busy` it
     * spins, is disabled and shows `busyTitle`.
     */
    headerAction?: { label: string; title: string; onClick: () => void; busy?: boolean; busyTitle?: string };
    onButtonClick?: (row: T) => void;
    options?: string[];
    /** A select's choices for one row, instead of `options` (e.g. bought items' own status list). */
    rowOptions?: (row: T) => string[];
    /** Locks the cell (like a locked Excel cell: it can be selected and copied, not changed). */
    isDisabled?: (row: T) => boolean;
    /** Marks the cell as edited, not saved yet (class "cell-modified", the ✎ pen). */
    isModified?: (row: T) => boolean;
    /** Extra class for a select cell from its value (e.g. a status colour). */
    valueClass?: (value: string | number) => string | undefined;
    /** A problem with the cell's value: marks the cell (class "cell-problem") and shows the text on hover. */
    problem?: (row: T) => string | undefined;
    /** The cell's tooltip (instead of its full text); a problem note still shows its own. */
    cellTitle?: (row: T) => string | undefined;
    /** Grey hint shown in an empty cell (default "—"). */
    placeholder?: (row: T) => string | undefined;
    /** A number cell shows 0 (unset, e.g. mass or price) as empty, with `placeholder`. Empty is saved as 0. */
    blankZero?: boolean;
    /**
     * Merged cells, like Excel: consecutive shown rows with the same non-empty
     * key show this column as one cell spanning them (the first row's value).
     * An edit there changes only the first row; the page applies it to the rest.
     */
    mergeKey?: (row: T) => string | undefined;
    /**
     * How a value is shown, without changing it (e.g. a stored "new" shown as
     * "חדש" in Hebrew): the cell, its tooltip, a select's choices and the ▾
     * filter's list. Editing, sorting, filtering, copying and saving use the value.
     */
    display?: (value: string, row?: T) => string;
    /**
     * The cell's text worked out from the whole row, even when its value is
     * empty (e.g. a purchased item's Designer: its producer). Takes the place
     * of `display` in the cell, its tooltip, the ▾ filter and exports; sorting,
     * copying and saving still use the value.
     */
    shown?: (row: T) => string;
}

interface TableParam<T extends RowData> {
    data: T[],
    columnsData: ColumnConfig<T>[],
    newRowFunction: ((id: string, parentId: string | null) => T) | undefined,
    setData: (newData: T[]) => void,
    minLastColWidth?: number;
    defaultColWidth?: number;
    removeTopRow?: boolean;
    initialSort?: SortConfig;
    /** Keeps the header row visible while scrolling (the table scrolls inside its own box, sized to the window). */
    stickyHeader?: boolean;
    /** Number of leftmost columns kept visible while scrolling sideways (Excel's freeze panes; the row numbers always are). */
    frozenColumns?: number;
    /**
     * Shows only rows this returns true for, plus the parents leading to them
     * (opened, whatever their expand state). Undefined shows everything.
     * The columns' own ▾ filters apply on top of it.
     */
    rowFilter?: (row: T) => boolean;
    /** Rows this returns true for are left out (with anything under them); expanding works as usual. */
    hideRow?: (row: T) => boolean;
    /** No longer used: Excel-style selection is always on (grid/useGrid.ts). */
    cellSelection?: boolean;
    /**
     * The selection changed: the distinct rows it covers, and its columns and
     * cells (for a bar that edits the selection; mark that bar
     * data-keep-cell-selection so pressing it keeps the selection).
     */
    onSelectionChange?: (rows: T[], selection: GridSelectionInfo) => void;
    /** Filled with the Table's API (TableApi) while it's mounted. */
    apiRef?: React.RefObject<TableApi | null>;
    /**
     * Marks rows: the row gets `row-mark row-mark-<kind>` (a tint; "copy" and
     * "original" have their own) and `tag` as a small pill before its name.
     */
    rowMark?: (row: T) => RowMark | undefined;
    /**
     * The row numbers people see: row id → its number (the first shown row
     * with that id). Called when the shown rows' order changes (expanding,
     * sorting, filtering); rows not shown aren't in it.
     */
    onRowNumbers?: (numbers: ReadonlyMap<string, number>) => void;
    /**
     * Value edits (typing, paste, fill, Delete, undo / redo, a tick), one call
     * per user action, each row id + column once. Given, edits go only here
     * (the host applies them to every use of the row); left out, the Table
     * writes them into every row with that id through setData.
     */
    onCellsChange?: (changes: CellChange[]) => void;
    /** Locks a cell, on top of its column's isDisabled. */
    isCellEditable?: (row: T, col: ColumnConfig<T>) => boolean;
    /**
     * A row's tone: "standard" gives standard parts' rows a faint tint (class
     * row-standard), weaker than hover, selection, edited and problem cells.
     */
    rowTone?: (row: T) => 'standard' | undefined;
    /** Built-in Ctrl+Z / Ctrl+Y for the table's edits (default on). Off: those keys are left to the page. */
    history?: boolean;
    /** The status bar under the table: items, edited, to fix, and the selection's Count / Sum / Average (default on). */
    statusBar?: boolean;
    /**
     * Remember this table's column widths, order, sort and hidden columns in
     * this browser under this name, and offer "Columns…" and "Reset columns"
     * in the header menu (QW7/QW8). Left out, nothing is remembered.
     */
    storageKey?: string;
}

/** Width of the row-number column (Excel's row headers), in px. */
const ROW_NUM_WIDTH = 44;
/** Below this, a header's sides shrink to the ▾ so its title has room to wrap (.th-narrow). */
const NARROW_HEADER = 150;

const valueOf = (row: RowData, key: string): unknown => (row as unknown as Record<string, unknown>)[key];

function Table<T extends RowData>({ data, columnsData, newRowFunction, setData, minLastColWidth = 120, defaultColWidth = 120, removeTopRow = false, initialSort, stickyHeader = false, frozenColumns = 0, rowFilter, hideRow, onSelectionChange, onCellsChange, isCellEditable, rowTone, history = true, statusBar = true, storageKey, apiRef, rowMark, onRowNumbers }: TableParam<T>) {
    // The remembered layout, read once (table/tableLayout.ts).
    const [savedLayout] = useState(() => readTableLayout(storageKey));
    const [hiddenColumns, setHiddenColumns] = useState<ReadonlySet<string>>(() => new Set(savedLayout.hidden ?? []));
    const [showColumnsList, setShowColumnsList] = useState(false);

    const [contextMenu, setContextMenu] = useState<ContextMenuState>({ visible: false, x: 0, y: 0, columnIndex: -1 });
    const [headerMenu, setHeaderMenu] = useState<{ key: string; x: number; y: number } | null>(null);
    /** The columns' ▾ value filters: the values each shows (text, BLANK for empty). */
    const [columnFilters, setColumnFilters] = useState<ReadonlyMap<string, ReadonlySet<string>>>(new Map());

    // Tooltip of a problem cell, and short notes (a refused value) (table/useProblemTip.ts, drawn by ProblemTip).
    const { problemTip, showProblemTip, hideProblemTip } = useProblemTip();

    // Bottom scrollbar synced with the table (table/useSyncedHScroll.ts).
    const { wrapperRef, bottomScrollRef, tableWidth } = useSyncedHScroll();

    // Unchanged state when already closed: this runs on every scroll and click,
    // and a new object each time re-rendered the whole table.
    const closeContextMenu = () => setContextMenu(prev => (prev.visible ? { ...prev, visible: false } : prev));

    // The columns in the user's order, and dragging them (table/useColumnReorder.ts).
    const {
        columns,
        allColumns,
        columnOrder,
        setColumnOrder,
        moveColumn,
        draggedIdx,
        isHandleDragging,
        setIsHandleDragging,
        handleDragStart,
        handleDragOver,
        handleDrop,
        resetDragState,
        getDropIndicatorClass,
    } = useColumnReorder(columnsData, () => closeContextMenu(), { initialOrder: savedLayout.order, hidden: hiddenColumns });
    const [sortConfig, setSortConfig] = useState<SortConfig | null>(savedLayout.sort !== undefined ? savedLayout.sort : initialSort ?? null);

    // Sticky header: the box reaches the bottom of the window, leaving room for the status bar.
    const fitHeight = useStickyFit(wrapperRef, stickyHeader, statusBar ? 34 : 0);

    const contextMenuRef = useRef<HTMLDivElement>(null);

    // The column menu closes on a press anywhere outside it, also outside the table.
    useEffect(() => {
        if (!contextMenu.visible) return;
        const handlePointerDown = (e: PointerEvent) => {
            if (!contextMenuRef.current?.contains(e.target as Node)) closeContextMenu();
        };
        window.addEventListener('pointerdown', handlePointerDown, true);
        return () => window.removeEventListener('pointerdown', handlePointerDown, true);
    }, [contextMenu.visible]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') closeContextMenu();
        };
        const handleScroll = () => closeContextMenu();
        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('scroll', handleScroll, true);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('scroll', handleScroll, true);
        };
    }, []);

    // Column widths: dragged, fitted, and the last one filling the table (table/useColumnResize.ts).
    const { columnWidths, setColumnWidths, autoLastColWidth, handleResizeStart } =
        useColumnResize(columns, wrapperRef, defaultColWidth, minLastColWidth, savedLayout.widths);

    // The table's visible width, for narrow screens (below).
    const [wrapperWidth, setWrapperWidth] = useState(0);
    useEffect(() => {
        const wrapper = wrapperRef.current;
        if (!wrapper) return;
        const ro = new ResizeObserver(() => setWrapperWidth(wrapper.clientWidth));
        ro.observe(wrapper);
        return () => ro.disconnect();
    }, [wrapperRef]);
    // 10 characters in the cells' font: a column's narrowest width (minColumnWidth).
    const tenCharsRef = useRef<HTMLSpanElement>(null);
    const [tenChars, setTenChars] = useState(0);
    useLayoutEffect(() => {
        const measure = () => setTenChars(tenCharsRef.current?.getBoundingClientRect().width ?? 0);
        measure();
        document.fonts?.ready.then(measure).catch(() => {});
    }, []);
    // A narrow table (a phone, the side panel): frozen columns are capped (colWidth).
    const isNarrow = frozenColumns > 0 && wrapperWidth > 0 && wrapperWidth < 640;

    // Remember the layout as it changes (only with a storageKey).
    useEffect(() => {
        if (!storageKey) return;
        writeTableLayout(storageKey, { widths: columnWidths, order: columnOrder, sort: sortConfig, hidden: [...hiddenColumns] });
    }, [storageKey, columnWidths, columnOrder, sortConfig, hiddenColumns]);

    const toggleColumn = (key: string) =>
        setHiddenColumns((current) => {
            const next = new Set(current);
            if (next.has(key)) next.delete(key);
            else next.add(key);
            return next;
        });

    /** Back to the table as the page defines it: widths, order, sort, filters, all columns shown. */
    const resetColumns = () => {
        if (storageKey) clearTableLayout(storageKey);
        setColumnWidths({});
        setColumnOrder(columnsData.map((c) => c.key));
        setSortConfig(initialSort ?? null);
        setHiddenColumns(new Set());
        setColumnFilters(new Map());
        closeContextMenu();
    };

    // ---- which rows show ------------------------------------------------------

    const childrenByParent = useMemo(() => groupChildren(data), [data]);
    // The page's filter and the columns' ▾ filters together.
    const combinedFilter = useMemo(() => {
        if (columnFilters.size === 0) return rowFilter;
        const checks = [...columnFilters].map(([key, allowed]) => {
            const col = columnsData.find((c) => c.key === key);
            return (row: T) => {
                if (!col) return true;
                const text = col.shown ? col.shown(row) : cellText(col, valueOf(row, key));
                return allowed.has(text === "" ? BLANK : text);
            };
        });
        return (row: T) => (!rowFilter || rowFilter(row)) && checks.every((check) => check(row));
    }, [rowFilter, columnFilters, columnsData]);
    const filterSets = useMemo(() => (combinedFilter ? filterMatches(data, combinedFilter) : null), [data, combinedFilter]);
    const visibleData = useMemo(
        () => visibleRows(childrenByParent, sortConfig, filterSets, hideRow),
        [childrenByParent, sortConfig, filterSets, hideRow]
    );
    const renderedRows = useMemo(
        () => visibleData.filter((_row, i) => !removeTopRow || i !== 0),
        [visibleData, removeTopRow]
    );
    const mergeSpans = useMemo(() => mergedCellSpans(columns, renderedRows), [columns, renderedRows]);
    const rowKeys = useMemo(() => renderKeys(visibleData), [visibleData]);
    const isParent = (id: string) => childrenByParent.has(id);

    // ---- problems and edits, also under collapsed assemblies -------------------

    const parentsOf = useMemo(() => {
        const m = new Map<string, (string | null)[]>();
        for (const row of data) m.set(row.id, [...(m.get(row.id) ?? []), row.parentId]);
        return m;
    }, [data]);
    const ancestorsOf = useCallback((id: string) => {
        const out = new Set<string>();
        const walk = (rid: string) => {
            for (const p of parentsOf.get(rid) ?? []) {
                if (p === null || out.has(p)) continue;
                out.add(p);
                walk(p);
            }
        };
        walk(id);
        return out;
    }, [parentsOf]);

    const { problemRows, editedCells, hiddenBelow } = useMemo(() => {
        // Every column's problems, hidden ones too. `key`: the first SHOWN problem
        // column ("" when all are hidden); `hiddenText`: then the problems, for the
        // row-number cell's warning icon (no shown cell has one).
        const problemRows = new Map<string, { name: string; text: string; key: string; hiddenText: string }>();
        const shown = new Set(columns.map((c) => c.key));
        const editsByRow = new Map<string, number>();
        let editedCells = 0;
        const seen = new Set<string>();
        for (const row of data) {
            if (seen.has(row.id)) continue;
            seen.add(row.id);
            const texts: string[] = [];
            let firstKey = "";
            let edits = 0;
            for (const col of allColumns) {
                const p = col.problem?.(row);
                if (p) { texts.push(p); if (shown.has(col.key)) firstKey ||= col.key; }
                if (shown.has(col.key) && col.isModified?.(row)) edits++;
            }
            if (texts.length) {
                const text = texts.join(" ");
                problemRows.set(row.id, { name: String(valueOf(row, "name") ?? row.id), text, key: firstKey, hiddenText: firstKey ? "" : text });
            }
            if (edits) { editsByRow.set(row.id, edits); editedCells += edits; }
        }
        const hiddenBelow = new Map<string, HiddenBelow>();
        const get = (id: string) => hiddenBelow.get(id) ?? (hiddenBelow.set(id, { problems: [], edits: 0 }), hiddenBelow.get(id)!);
        for (const [id, p] of problemRows) for (const a of ancestorsOf(id)) get(a).problems.push({ id, name: p.name, text: p.text });
        for (const [id, n] of editsByRow) for (const a of ancestorsOf(id)) get(a).edits += n;
        return { problemRows, editedCells, hiddenBelow };
    }, [data, columns, allColumns, ancestorsOf]);

    // ---- the grid (selection, keys, editing, clipboard, fill, undo) ------------

    const noteTimer = useRef<number | undefined>(undefined);
    const showNote = useCallback((pos: CellPos, text: string) => {
        const el = wrapperRef.current?.querySelector<HTMLElement>(`td[data-r="${pos.row}"][data-c="${pos.col}"]`);
        if (!el) return;
        showProblemTip(el, text);
        window.clearTimeout(noteTimer.current);
        noteTimer.current = window.setTimeout(hideProblemTip, 2600);
    }, [wrapperRef]); // eslint-disable-line react-hooks/exhaustive-deps

    const grid = useGrid({
        rows: renderedRows,
        columns,
        data,
        setData,
        wrapperRef,
        onCellsChange,
        isCellEditable,
        history,
        onSelectionChange,
        onNote: showNote,
    });

    // Opening the path to rows (a problem badge, "show next"), then selecting the first.
    const pendingReveal = useRef<string[] | null>(null);
    const [revealTick, setRevealTick] = useState(0);
    const reveal = useCallback((ids: string[]) => {
        if (ids.length === 0) return;
        const open = new Set<string>();
        for (const id of ids) for (const a of ancestorsOf(id)) open.add(a);
        pendingReveal.current = ids;
        if ([...open].some((id) => data.some((r) => r.id === id && !r.isExpanded))) {
            setData(data.map((row) => (open.has(row.id) && !row.isExpanded ? { ...row, isExpanded: true } : row)));
        } else {
            setRevealTick((t) => t + 1);
        }
    }, [ancestorsOf, data, setData]);
    useEffect(() => {
        const ids = pendingReveal.current;
        if (!ids) return;
        pendingReveal.current = null;
        const r = renderedRows.findIndex((row) => row.id === ids[0]);
        if (r < 0) return;
        const key = problemRows.get(ids[0])?.key;
        const c = Math.max(0, key ? columns.findIndex((col) => col.key === key) : treeColumnIndexOf(columns));
        grid.selectCell({ row: r, col: c }, { scroll: true });
        wrapperRef.current?.focus({ preventScroll: true });
    }, [renderedRows, revealTick]); // eslint-disable-line react-hooks/exhaustive-deps

    // Rows lit up for a moment (reveal with flash): off first, so the same rows light up again.
    const [flashRows, setFlashRows] = useState<ReadonlySet<string> | null>(null);
    const flashTimer = useRef<number | undefined>(undefined);
    useEffect(() => () => window.clearTimeout(flashTimer.current), []);
    const revealRows = useCallback((ids: string[], opts?: { flash?: boolean }) => {
        reveal(ids);
        if (!opts?.flash || ids.length === 0) return;
        window.clearTimeout(flashTimer.current);
        setFlashRows(null);
        requestAnimationFrame(() => setFlashRows(new Set(ids)));
        flashTimer.current = window.setTimeout(() => setFlashRows(null), FLASH_MS + 100);
    }, [reveal]);

    const setColumnOnSelection = grid.setColumnOnSelection;
    useEffect(() => {
        if (!apiRef) return;
        apiRef.current = { setColumnOnSelection, reveal: revealRows };
        return () => { apiRef.current = null; };
    }, [apiRef, setColumnOnSelection, revealRows]);

    // The row numbers shown (onRowNumbers), told only when they change.
    const rowNumbersSent = useRef("");
    useEffect(() => {
        if (!onRowNumbers) return;
        const numbers = new Map<string, number>();
        renderedRows.forEach((row, i) => { if (!numbers.has(row.id)) numbers.set(row.id, i + 1); });
        const signature = [...numbers.keys()].join("|");
        if (signature === rowNumbersSent.current) return;
        rowNumbersSent.current = signature;
        onRowNumbers(numbers);
    }, [renderedRows, onRowNumbers]);

    // "Show next": the problem rows in tree order, one after another.
    const nextProblem = useRef(0);
    const showNextProblem = () => {
        const order: string[] = [];
        const walk = (pid: string | null) => {
            for (const row of sortSiblings(childrenByParent.get(pid) ?? [], sortConfig)) {
                if (problemRows.has(row.id) && !order.includes(row.id)) order.push(row.id);
                walk(row.id);
            }
        };
        walk(null);
        if (order.length === 0) return;
        reveal([order[nextProblem.current % order.length]]);
        nextProblem.current++;
    };

    // ---- column sizes -----------------------------------------------------------

    // Fits a column to its longest shown value (double-click on its resize handle).
    const handleResizeDoubleClick = (e: React.MouseEvent, key: string, label: string, min: number) => {
        e.stopPropagation();
        let maxChars = label.length + 4; // the title is uppercase, with the ▾ beside it
        visibleData.forEach(row => {
            const val = row[key as keyof typeof data[0]];
            const str = val !== null && val !== undefined ? String(val) : '';
            // The tree column also holds the row's indent, arrow and count (about 7.5 px a character).
            const indentChars = isTree && columns[treeColumnIndex]?.key === key ? Math.ceil((row.level * TREE_INDENT + 60) / 7.5) : 0;
            maxChars = Math.max(maxChars, str.length + indentChars);
        });

        const tightFitWidth = Math.ceil((maxChars * 7.5) + 32);
        setColumnWidths(prev => ({ ...prev, [key]: Math.max(min, tightFitWidth) }));
    };

    const handleAddRow = (parentId: string | null = null) => {
        if (!newRowFunction) return;
        // Random, so two rows added in the same millisecond can't share an id.
        const newRow = newRowFunction(crypto.randomUUID(), parentId);

        let newData = [...data, newRow];
        if (parentId !== null) newData = newData.map(row => row.id === parentId ? { ...row, isExpanded: true } : row);
        setData(newData);
        closeContextMenu();
    };

    const toggleExpand = (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        setData(data.map(row => row.id === id ? { ...row, isExpanded: !row.isExpanded } : row));
    };

    /** The column's width as set, or its default (the last one stretches to fill the table). */
    const baseColWidth = (col: ColumnConfig, idx: number): number => {
        const isLast = idx === columns.length - 1;
        return userWidthOf(col, columnWidths) ?? (isLast && autoLastColWidth !== null ? Math.max(minLastColWidth, autoLastColWidth - ROW_NUM_WIDTH) : col.width ?? defaultColWidth);
    };

    // The tree (each row's indent and expand arrow) goes in the first column
    // that isn't a picture, only when something in the table can expand.
    const treeColumnIndex = treeColumnIndexOf(columns);
    const isTree = renderedRows.some((row) => isParent(row.id) || (row.level ?? 0) > 0);
    // Wide enough for the deepest shown row's indent, arrow and 10 characters of its name.
    const treeMin = isTree ? treeColumnMinWidth(Math.max(0, ...renderedRows.map((row) => row.level ?? 0)), tenChars > 0 ? Math.ceil(tenChars + CELL_PADDING / 2) : undefined) : 0;
    // Any column can be narrowed to 10 characters; what doesn't fit is cut with "…" (shown whole on hover).
    const minWidthOf = (idx: number) => Math.max(minColumnWidth(tenChars, columns[idx]?.type), idx === treeColumnIndex ? treeMin : 0);

    // On a narrow table the frozen columns share at most half its width (QW25).
    const frozenCaps = isNarrow
        ? narrowFrozenWidths(
              columns
                  .slice(0, Math.min(frozenColumns, columns.length - 1))
                  .map((col, idx) => ({
                      key: col.key,
                      width: Math.max(baseColWidth(col, idx), minWidthOf(idx)),
                      image: col.type === 'image',
                      min: minWidthOf(idx) || undefined,
                  })),
              wrapperWidth - ROW_NUM_WIDTH
          )
        : new Map<string, number>();

    /**
     * Until the user sizes it, a column is at least wide enough for its whole
     * title (uppercase, about 8.6 px a letter) and the ▾ on each side.
     */
    const titleWidth = (col: ColumnConfig) => (col.type === 'image' ? 0 : Math.ceil(col.label.length * 8.6) + 76);

    /** Width of the column at `idx`: as set, capped when frozen on a narrow table. */
    const colWidth = (col: ColumnConfig, idx: number): number => {
        return frozenCaps.get(col.key) ?? Math.max(baseColWidth(col, idx), minWidthOf(idx), userWidthOf(col, columnWidths) === undefined ? titleWidth(col) : 0);
    };
    // The widths shown; the table is exactly as wide as they add up to (the last one fills any room left).
    const shownWidths = fitColumnWidths(
        columns.map((col, idx) => colWidth(col, idx)),
        columns.map((col, idx) => frozenCaps.get(col.key) ?? minWidthOf(idx)),
        wrapperWidth - ROW_NUM_WIDTH
    );
    const shownTableWidth = ROW_NUM_WIDTH + shownWidths.reduce((sum, w) => sum + w, 0);

    // Frozen columns stick to the left, after the row numbers; each one's offset is the width of those before it.
    const frozenCount = Math.min(frozenColumns, Math.max(columns.length - 1, 0));
    const frozenLeft: number[] = [];
    for (let i = 0, left = ROW_NUM_WIDTH; i < frozenCount; i++) {
        frozenLeft.push(left);
        left += shownWidths[i];
    }
    // A sideways scroll never ends with a column cut off under the frozen ones.
    useColumnSnap(wrapperRef, frozenCount);
    const frozenClass = (idx: number) =>
        idx < frozenCount ? `cell-frozen${idx === frozenCount - 1 ? ' cell-frozen-last' : ''}` : '';
    const frozenStyle = (idx: number): React.CSSProperties | undefined =>
        idx < frozenCount ? { left: frozenLeft[idx] } : undefined;

    const handleContextMenu = (e: React.MouseEvent, key: string) => {
        e.preventDefault();
        const originalIndex = columns.findIndex(c => c.key === key);
        setShowColumnsList(false);
        setContextMenu({ visible: true, x: e.clientX, y: e.clientY, columnIndex: originalIndex });
    };

    // ---- the ▾ menus ------------------------------------------------------------

    const openHeaderMenu = (e: React.MouseEvent, key: string) => {
        e.stopPropagation();
        const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
        setHeaderMenu((m) => (m?.key === key ? null : { key, x: r.right - 240, y: r.bottom + 4 }));
    };
    const menuColumn = headerMenu ? columns.find((c) => c.key === headerMenu.key) : undefined;
    const menuValues = useMemo(() => {
        if (!menuColumn) return [];
        const set = new Set<string>();
        for (const row of data) {
            const t = menuColumn.shown ? menuColumn.shown(row) : cellText(menuColumn, valueOf(row, menuColumn.key));
            set.add(t === "" ? BLANK : t);
        }
        const numeric = menuColumn.type === "number";
        return [...set].sort((a, b) => (a === BLANK ? 1 : b === BLANK ? -1 : numeric ? Number(a) - Number(b) : a.localeCompare(b, undefined, { numeric: true })));
    }, [menuColumn, data]);

    const selectedRowNums = new Set<number>();
    renderedRows.forEach((_r, i) => { if (grid.rowInSelection(i)) selectedRowNums.add(i); });

    const t = strings.useT();
    return (
        <div className="table-root" onClick={closeContextMenu}>
            {newRowFunction &&
                <div className="table-controls">
                    <button onClick={() => handleAddRow()}>{t("addItem")}</button>
                </div>
            }

            <div
                className={`table-wrapper ${stickyHeader ? 'table-wrapper-sticky' : ''}`}
                ref={wrapperRef}
                // The grid keeps its columns left to right in Hebrew too (frozen
                // columns, scrolling and the fill handle are laid out that way);
                // each text cell takes its own direction (dir="auto").
                dir="ltr"
                role="grid"
                aria-rowcount={renderedRows.length + 1}
                aria-colcount={columns.length + 1}
                aria-multiselectable="true"
                tabIndex={0}
                onKeyDown={grid.onGridKeyDown}
                style={{
                    scrollbarWidth: 'none',
                    msOverflowStyle: 'none',
                    ...(stickyHeader && fitHeight !== null ? { maxHeight: `${fitHeight}px` } : {}),
                }}
            >
                <table className="custom-table" style={{ width: shownTableWidth }}>
                    <colgroup>
                        <col style={{ width: ROW_NUM_WIDTH }} />
                        {columns.map((col, idx) => (
                            <col key={col.key} style={{ width: shownWidths[idx] }} />
                        ))}
                    </colgroup>
                    <thead>
                        <tr>
                            <th
                                className={`table-th row-num row-num-corner ${stickyHeader ? 'th-sticky' : ''}`}
                                onMouseDown={(e) => { e.preventDefault(); wrapperRef.current?.focus({ preventScroll: true }); }}
                                onClick={() => { (document.activeElement as HTMLElement | null)?.blur?.(); wrapperRef.current?.focus({ preventScroll: true }); grid.selectAll(); }}
                                title={t("selectAll")}
                                aria-label={t("selectAllShort")}
                            />
                            {columns.map((col, index) => {
                                const sorted = sortConfig?.key === col.key ? sortConfig.direction : null;
                                const filtered = columnFilters.has(col.key);
                                return (
                                    <th
                                        key={col.key}
                                        data-col-key={col.key}
                                        role="columnheader"
                                        aria-sort={sorted ? (sorted === 'asc' ? 'ascending' : 'descending') : undefined}
                                        draggable={isHandleDragging}
                                        onDragStart={(e) => handleDragStart(e, index)}
                                        onDragOver={(e) => handleDragOver(e, index)}
                                        onDrop={() => handleDrop(index)}
                                        onDragEnd={resetDragState}
                                        onContextMenu={(e) => handleContextMenu(e, col.key)}
                                        className={`table-th ${col.type === 'image' ? 'th-image' : ''} ${shownWidths[index] < NARROW_HEADER ? 'th-narrow' : ''} ${stickyHeader ? 'th-sticky' : ''} ${frozenClass(index)} ${draggedIdx === index ? 'dragging-active' : ''} ${getDropIndicatorClass(index)} ${grid.colInSelection(index) ? 'th-in-selection' : ''}`}
                                        style={frozenStyle(index)}
                                    >
                                        <div className="th-content-wrapper">
                                            <span className="th-side" aria-hidden="true">
                                                <span className="grid-drag-handle" draggable onMouseDown={() => setIsHandleDragging(true)} onMouseUp={() => setIsHandleDragging(false)} title={t("dragColumn")}>⋮⋮</span>
                                            </span>
                                            <button
                                                type="button"
                                                className="th-title"
                                                onMouseDown={(e) => e.preventDefault()}
                                                onClick={(e) => grid.selectColumn(e, index)}
                                                title={t("selectColumn", { label: isolate(col.label) })}
                                            >
                                                <span className="th-text" dir="auto">{col.label}</span>
                                            </button>
                                            <span className="th-side th-side-right">
                                                {col.headerAction && (
                                                    <button
                                                        type="button"
                                                        className={`th-action-btn${col.headerAction.busy ? ' busy' : ''}`}
                                                        onMouseDown={(e) => e.stopPropagation()}
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            col.headerAction?.onClick();
                                                        }}
                                                        disabled={col.headerAction.busy}
                                                        aria-label={col.headerAction.label}
                                                        aria-busy={col.headerAction.busy || undefined}
                                                        title={col.headerAction.busy ? (col.headerAction.busyTitle ?? col.headerAction.title) : col.headerAction.title}
                                                    >
                                                        {col.headerAction.busy ? (
                                                            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2a6 6 0 1 0 6 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" /></svg>
                                                        ) : (
                                                            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M8 2.5v7M4.8 6.6 8 9.8l3.2-3.2M3 12.5h10" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" /></svg>
                                                        )}
                                                    </button>
                                                )}
                                                {sorted && <span className="sort-indicator" aria-hidden="true">{sorted === 'asc' ? '↑' : '↓'}</span>}
                                                {col.type !== 'image' && col.type !== 'button' && (
                                                    <button
                                                        type="button"
                                                        className={`th-filter-btn${filtered ? ' active' : ''}${headerMenu?.key === col.key ? ' open' : ''}`}
                                                        onMouseDown={(e) => e.stopPropagation()}
                                                        onClick={(e) => openHeaderMenu(e, col.key)}
                                                        aria-label={t("sortFilterOf", { label: isolate(col.label) })}
                                                        aria-haspopup="dialog"
                                                        title={filtered ? t("filteredSortFilter") : t("sortFilter")}
                                                    >
                                                        {filtered ? (
                                                            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 3h11l-4.2 5v4.5l-2.6 1V8L2.5 3Z" fill="currentColor" /></svg>
                                                        ) : (
                                                            <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                                                        )}
                                                    </button>
                                                )}
                                            </span>
                                        </div>
                                        {/* A picture column keeps its width: no handle (isResizableColumn). */}
                                        {isResizableColumn(col) && (
                                            <div
                                                className="col-resize-handle"
                                                aria-hidden="true"
                                                onPointerDown={(e) => handleResizeStart(e, col.key, minWidthOf(index))}
                                                onDoubleClick={(e) => handleResizeDoubleClick(e, col.key, col.label, minWidthOf(index))}
                                            />
                                        )}
                                    </th>
                                );
                            })}
                        </tr>
                    </thead>
                    <tbody>
                        {renderedRows.map((row, rowIndex) => {
                            const isRowParent = isParent(row.id);
                            const mark = rowMark?.(row);
                            const markClass = mark ? ` row-mark row-mark-${mark.kind.toLowerCase().replace(/[^a-z0-9-]/g, "")}` : "";
                            // A problem only in hidden columns: its icon and tip on the row number.
                            const hiddenProblem = problemRows.get(row.id)?.hiddenText ?? "";
                            return (
                                <tr key={rowKeys.get(row) ?? row.id} data-row-id={row.id} className={`table-tr${isRowParent ? ' row-parent' : ''}${rowTone?.(row) === 'standard' ? ' row-standard' : ''}${markClass}${flashRows?.has(row.id) ? ' row-flash' : ''}`}>
                                    <td
                                        className={`table-td row-num${selectedRowNums.has(rowIndex) ? ' row-num-on' : ''}`}
                                        onMouseDown={(e) => grid.onRowHeaderMouseDown(e, rowIndex)}
                                        onMouseEnter={(e) => {
                                            grid.onCellMouseEnter(rowIndex, 0);
                                            if (hiddenProblem) showProblemTip(e.currentTarget, hiddenProblem);
                                        }}
                                        onMouseLeave={hiddenProblem ? hideProblemTip : undefined}
                                        title={hiddenProblem ? undefined : t("selectRow")}
                                    >
                                        {hiddenProblem && <WarnIcon />}
                                        {rowIndex + 1}
                                    </td>
                                    {columns.map((col, colIndex) => {
                                        const span = mergeSpans.get(col.key)?.[rowIndex] ?? 1;
                                        if (span === 0) return null; // covered by the merged cell above
                                        const isEditing = grid.editing && grid.editing.row === rowIndex && grid.editing.col === colIndex ? grid.editing : null;
                                        const treeColumn = isTree && colIndex === treeColumnIndex;
                                        return (
                                            <TableCell
                                                key={col.key}
                                                row={row}
                                                col={col}
                                                rowIndex={rowIndex}
                                                colIndex={colIndex}
                                                span={span}
                                                isRowParent={isRowParent}
                                                childCount={childrenByParent.get(row.id)?.length ?? 0}
                                                treeColumn={treeColumn}
                                                filtering={!!filterSets}
                                                className={`${frozenClass(colIndex)} ${getDropIndicatorClass(colIndex)}`}
                                                style={frozenStyle(colIndex)}
                                                active={grid.isActive(rowIndex, colIndex)}
                                                selected={grid.isSelected(rowIndex, colIndex)}
                                                fillPreview={grid.isFillPreview(rowIndex, colIndex)}
                                                fillHandle={grid.hasFillHandle(rowIndex, colIndex)}
                                                editing={isEditing}
                                                locked={!grid.canEdit(rowIndex, colIndex)}
                                                hidden={treeColumn && isRowParent && !row.open ? hiddenBelow.get(row.id) : undefined}
                                                onToggleExpand={toggleExpand}
                                                onShowProblem={showProblemTip}
                                                onHideProblem={hideProblemTip}
                                                onMouseDown={grid.onCellMouseDown}
                                                onMouseEnter={grid.onCellMouseEnter}
                                                onDoubleClick={(r, c) => grid.startEditing({ row: r, col: c }, 'edit')}
                                                onFillHandleMouseDown={grid.onFillHandleMouseDown}
                                                onEditorText={grid.setEditorText}
                                                onFinishEdit={grid.finishEditing}
                                                onToggleBoolean={(r, c) => grid.startEditing({ row: r, col: c }, 'edit')}
                                                onReveal={reveal}
                                                markTag={mark && colIndex === treeColumnIndex ? mark.tag : undefined}
                                            />
                                        );
                                    })}
                                </tr>
                            );
                        })}
                        {visibleData.length === 0 && (
                            <tr>
                                <td colSpan={columns.length + 1} className="table-empty">
                                    {filterSets ? t("noMatch") : t("noItems")}
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            <span ref={tenCharsRef} className="tbl-ten-chars" aria-hidden="true" />
            <ProblemTip tip={problemTip} />

            {/* Synced Bottom Horizontal Scrollbar */}
            <div
                ref={bottomScrollRef}
                className="table-hscroll overflow-x-auto sticky bottom-0 z-20"
                dir="ltr"
                style={{ height: '14px', marginTop: '2px' }}
            >
                <div style={{ width: `${tableWidth}px`, height: '1px' }} />
            </div>

            {statusBar && (
                <StatusBar
                    items={new Set(data.map((r) => r.id)).size}
                    edited={editedCells}
                    problems={problemRows.size}
                    onNextProblem={showNextProblem}
                    stats={grid.stats}
                    selectedCount={grid.selectedCount}
                />
            )}

            {headerMenu && menuColumn && (
                <HeaderMenu
                    key={headerMenu.key}
                    x={headerMenu.x}
                    y={headerMenu.y}
                    label={menuColumn.label}
                    values={menuValues}
                    allowed={columnFilters.get(menuColumn.key) ?? null}
                    sortDirection={sortConfig?.key === menuColumn.key ? sortConfig.direction : null}
                    numeric={menuColumn.type === 'number'}
                    display={menuColumn.display && !menuColumn.shown ? (v) => menuColumn.display!(v) : undefined}
                    onSort={(direction) => setSortConfig(direction ? { key: menuColumn.key, direction } : null)}
                    onFilter={(allowed) => setColumnFilters((m) => {
                        const next = new Map(m);
                        if (allowed) next.set(menuColumn.key, allowed);
                        else next.delete(menuColumn.key);
                        return next;
                    })}
                    onClose={() => setHeaderMenu(null)}
                />
            )}

            {contextMenu.visible && (
                <div ref={contextMenuRef} className="context-menu" style={{ top: contextMenu.y, left: contextMenu.x }} onClick={(e) => e.stopPropagation()}>
                    <button onClick={() => { if (contextMenu.columnIndex > 0) moveColumn(contextMenu.columnIndex, contextMenu.columnIndex - 1); closeContextMenu(); }} disabled={contextMenu.columnIndex === 0}>{t("moveLeft")}</button>
                    <button onClick={() => { if (contextMenu.columnIndex < columns.length - 1) moveColumn(contextMenu.columnIndex, contextMenu.columnIndex + 1); closeContextMenu(); }} disabled={contextMenu.columnIndex === columns.length - 1}>{t("moveRight")}</button>
                    {storageKey && (
                        <>
                            <button onClick={() => setShowColumnsList((open) => !open)} aria-expanded={showColumnsList}>
                                {t("columns")} {showColumnsList ? "▴" : "▾"}
                            </button>
                            {showColumnsList && (
                                <div role="group" aria-label={t("shownColumns")} className="max-h-64 overflow-y-auto px-2 pb-1">
                                    {allColumns.map((col) => {
                                        const shown = !hiddenColumns.has(col.key);
                                        return (
                                            <label key={col.key} className="flex items-center gap-2 py-0.5 text-sm cursor-pointer whitespace-nowrap">
                                                <input
                                                    type="checkbox"
                                                    checked={shown}
                                                    // The last shown column can't be hidden.
                                                    disabled={shown && columns.length === 1}
                                                    onChange={() => toggleColumn(col.key)}
                                                />
                                                <bdi>{col.label}</bdi>
                                            </label>
                                        );
                                    })}
                                </div>
                            )}
                            <button onClick={resetColumns}>{t("resetColumns")}</button>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}

export default Table;
