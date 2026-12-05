import { useEffect, useMemo, useRef, useState } from "react";
import { useColumnResize } from "./table/useColumnResize";
import { clearTableLayout, narrowFrozenWidths, readTableLayout, TREE_INDENT, treeColumnIndexOf, treeColumnMinWidth, writeTableLayout } from "./table/tableLayout";
import ProblemTip from "./table/ProblemTip";
import TableCell from "./table/TableCell";
import { useCellSelection } from "./table/useCellSelection";
import { useProblemTip } from "./table/useProblemTip";
import { useColumnReorder } from "./table/useColumnReorder";
import { useStickyFit } from "./table/useStickyFit";
import { useSyncedHScroll } from "./table/useSyncedHScroll";
import { filterMatches, groupChildren, mergedCellSpans, renderKeys, visibleRows } from "./table/visibleRows";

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
    /** The button's tooltip (and accessible name), e.g. what an icon button does. */
    buttonTitle?: string;
    onButtonClick?: (row: T) => void;
    options?: string[];
    /** A select's choices for one row, instead of `options` (e.g. bought items' own status list). */
    rowOptions?: (row: T) => string[];
    isDisabled?: (row: T) => boolean;
    /** Highlights the cell (class "cell-modified"), e.g. for an edit not saved yet. */
    isModified?: (row: T) => boolean;
    /** Extra class for a select cell from its value (e.g. a status colour). */
    valueClass?: (value: string | number) => string | undefined;
    /** A problem with the cell's value: marks the cell (class "cell-problem") and shows the text on hover or focus. */
    problem?: (row: T) => string | undefined;
    /** The cell's tooltip (instead of its full text); a problem note still shows its own. */
    cellTitle?: (row: T) => string | undefined;
    /** Grey hint shown in an empty text cell (e.g. the value used if it stays empty). */
    placeholder?: (row: T) => string | undefined;
    /** A number cell shows 0 (unset, e.g. mass or price) as empty, with `placeholder` ("—"). Empty is saved as 0. */
    blankZero?: boolean;
    /**
     * Merged cells, like Excel: consecutive shown rows with the same non-empty
     * key show this column as one cell spanning them (the first row's value).
     * An edit there changes only the first row; the page applies it to the rest.
     */
    mergeKey?: (row: T) => string | undefined;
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
    /** Number of leftmost columns kept visible while scrolling sideways (like Excel's freeze panes). */
    frozenColumns?: number;
    /**
     * Shows only rows this returns true for, plus the parents leading to them
     * (opened, whatever their expand state). Undefined shows everything.
     */
    rowFilter?: (row: T) => boolean;
    /** Rows this returns true for are left out (with anything under them); expanding works as usual. */
    hideRow?: (row: T) => boolean;
    /**
     * Excel-style cell selection (table/useCellSelection.ts): drag or
     * Shift-click a range, Ctrl+C / Ctrl+V / Ctrl+D / Delete on it. Off by
     * default: the table then behaves exactly as without it.
     */
    cellSelection?: boolean;
    /** With cellSelection: the distinct rows the selection covers, when it changes. */
    onSelectionChange?: (rows: T[]) => void;
    /**
     * Remember this table's column widths, order, sort and hidden columns in
     * this browser under this name, and offer "Columns…" and "Reset columns"
     * in the header menu (QW7/QW8). Left out, nothing is remembered.
     */
    storageKey?: string;
}

export function Table<T extends RowData>({ data, columnsData, newRowFunction, setData, minLastColWidth = 120, defaultColWidth = 120, removeTopRow = false, initialSort, stickyHeader = false, frozenColumns = 0, rowFilter, hideRow, cellSelection = false, onSelectionChange, storageKey }: TableParam<T>) {
    // The remembered layout, read once (table/tableLayout.ts).
    const [savedLayout] = useState(() => readTableLayout(storageKey));
    const [hiddenColumns, setHiddenColumns] = useState<ReadonlySet<string>>(() => new Set(savedLayout.hidden ?? []));
    const [showColumnsList, setShowColumnsList] = useState(false);

    const [contextMenu, setContextMenu] = useState<ContextMenuState>({ visible: false, x: 0, y: 0, columnIndex: -1 });

    // Tooltip of a problem cell (table/useProblemTip.ts, drawn by ProblemTip).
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

    // Sticky header: the box is sized to reach the bottom of the window (table/useStickyFit.ts).
    const fitHeight = useStickyFit(wrapperRef, stickyHeader);

    const contextMenuRef = useRef<HTMLDivElement>(null);

    // The column menu closes on a press anywhere outside it, also outside the
    // table (a click inside the table already closes it through the wrapper).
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

    /** Back to the table as the page defines it: widths, order, sort, all columns shown. */
    const resetColumns = () => {
        if (storageKey) clearTableLayout(storageKey);
        setColumnWidths({});
        setColumnOrder(columnsData.map((c) => c.key));
        setSortConfig(initialSort ?? null);
        setHiddenColumns(new Set());
        closeContextMenu();
    };



    // Which rows show, in what order and with what spans (table/visibleRows.ts).
    const childrenByParent = useMemo(() => groupChildren(data), [data]);
    const filterSets = useMemo(() => (rowFilter ? filterMatches(data, rowFilter) : null), [data, rowFilter]);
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

    // Excel-style selection, only when cellSelection is on (table/useCellSelection.ts).
    const selection = useCellSelection({
        enabled: cellSelection,
        rows: renderedRows,
        columns,
        data,
        setData,
        wrapperRef,
        onSelectionChange,
    });

    // Fits a column to its longest shown value (double-click on its resize handle).
    const handleResizeDoubleClick = (e: React.MouseEvent, key: string, label: string) => {
        e.stopPropagation();
        let maxChars = label.length;
        visibleData.forEach(row => {
            const val = row[key as keyof typeof data[0]];
            const str = val !== null && val !== undefined ? String(val) : '';
            // The tree column also holds the row's indent and arrow (about 7.5 px a character).
            const indentChars = isTree && columns[treeColumnIndex]?.key === key ? Math.ceil((row.level * TREE_INDENT + 32) / 7.5) : 0;
            maxChars = Math.max(maxChars, str.length + indentChars);
        });

        const tightFitWidth = Math.ceil((maxChars * 7.5) + 32);
        setColumnWidths(prev => ({ ...prev, [key]: Math.max(70, tightFitWidth) }));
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
        return columnWidths[col.key] ?? (isLast && autoLastColWidth !== null ? autoLastColWidth : col.width ?? defaultColWidth);
    };

    // On a narrow table the frozen columns share at most half its width, so the
    // other half is left for the columns that scroll (QW25). Narrowest first: a
    // column under its share keeps its width and leaves the rest to the others.
    // The tree (each row's indent and expand arrow) goes in the first column
    // that isn't a picture, only when something in the table can expand.
    const treeColumnIndex = treeColumnIndexOf(columns);
    const isTree = renderedRows.some((row) => isParent(row.id) || (row.level ?? 0) > 0);
    // Wide enough for the deepest shown row's indent, arrow and name.
    const treeMin = isTree ? treeColumnMinWidth(Math.max(0, ...renderedRows.map((row) => row.level ?? 0))) : 0;
    const minWidthOf = (idx: number) => (idx === treeColumnIndex ? treeMin : 0);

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
              wrapperWidth
          )
        : new Map<string, number>();

    /** Width of the column at `idx`: as set, capped when frozen on a narrow table. */
    const colWidth = (col: ColumnConfig, idx: number): number => {
        return frozenCaps.get(col.key) ?? Math.max(baseColWidth(col, idx), minWidthOf(idx));
    };

    // Frozen columns stick to the left; each one's offset is the width of those before it.
    const frozenCount = Math.min(frozenColumns, Math.max(columns.length - 1, 0));
    const frozenLeft: number[] = [];
    for (let i = 0, left = 0; i < frozenCount; i++) {
        frozenLeft.push(left);
        left += colWidth(columns[i], i);
    }
    const frozenClass = (idx: number) =>
        idx < frozenCount ? `cell-frozen${idx === frozenCount - 1 ? ' cell-frozen-last' : ''}` : '';
    const frozenStyle = (idx: number): React.CSSProperties | undefined =>
        idx < frozenCount ? { left: frozenLeft[idx] } : undefined;

    const handleCellChange = (rowId: string, col: ColumnConfig<T>, rawValue: CellValue) => {
        setData(
            data.map(row => (row.id === rowId ? { ...row, [col.key]: rawValue } : row)));
    };

    /**
     * Commits a number cell. Empty means 0. Text that isn't a whole number
     * (quantity, revision) or a plain decimal with a dot ("1.5", ".5", "2.")
     * is rejected and the cell goes back to its value, instead of being saved
     * as 0 or cut short ("1,5", "12g", "1e3").
     */
    const handleNumberBlur = (rowId: string, col: ColumnConfig<T>, rawValue: string | number): boolean => {
        const strVal = String(rawValue).trim();
        if (strVal === '' || strVal === '.') {
            handleCellChange(rowId, col, '0');
            return true;
        }

        if (col.key === 'quantity' || col.key === 'revision') {
            if (!/^\d+$/.test(strVal)) return false;
            handleCellChange(rowId, col, String(parseInt(strVal, 10)));
            return true;
        }

        if (!/^-?(\d+\.?\d*|\.\d+)$/.test(strVal)) return false;
        handleCellChange(rowId, col, String(Number(strVal)));
        return true;
    };


    const handleSortClick = (e: React.MouseEvent, key: string) => {
        e.stopPropagation();
        setSortConfig(prev => {
            if (!prev || prev.key !== key) return { key, direction: 'asc' };
            if (prev.direction === 'asc') return { key, direction: 'desc' };
            return null;
        });
    };

    const handleContextMenu = (e: React.MouseEvent, key: string) => {
        e.preventDefault();
        const originalIndex = columns.findIndex(c => c.key === key);
        setShowColumnsList(false);
        setContextMenu({ visible: true, x: e.clientX, y: e.clientY, columnIndex: originalIndex });
    };

    const handleCellKeyDown = (e: React.KeyboardEvent, rowIndex: number, colIndex: number) => {
        const target = e.currentTarget as HTMLInputElement | HTMLSelectElement;
        const isInput = target.tagName === 'INPUT';
        const input = target as HTMLInputElement;

        const isCtrl = e.ctrlKey;
        const isUp = e.key === 'ArrowUp';
        const isDown = e.key === 'ArrowDown';
        const isLeft = e.key === 'ArrowLeft';
        const isRight = e.key === 'ArrowRight';

        if (isUp || isDown) {
            e.preventDefault();
            const dRow = isUp ? -1 : 1;
            focusNextAvailableCell(rowIndex, colIndex, dRow, 0);
        } else if (isLeft) {
            if (isCtrl || (isInput && input.selectionStart === 0 && input.selectionEnd === 0)) {
                e.preventDefault();
                focusNextAvailableCell(rowIndex, colIndex, 0, -1);
            }
        } else if (isRight) {
            if (isCtrl || (isInput && input.selectionStart === input.value.length && input.selectionEnd === input.value.length)) {
                e.preventDefault();
                focusNextAvailableCell(rowIndex, colIndex, 0, 1);
            }
        } else if (e.key === 'Enter') {
            target.blur();
        }
    };

    const focusNextAvailableCell = (rIdx: number, cIdx: number, dRow: number, dCol: number) => {
        let targetRow = rIdx;
        let targetCol = cIdx;

        while (true) {
            targetRow += dRow;
            targetCol += dCol;

            if (targetRow < 0 || targetRow >= visibleData.length) break;
            if (targetCol < 0 || targetCol >= columns.length) break;

            // Only this table's cells (another table on the page uses the same indexes).
            const cellElement = wrapperRef.current?.querySelector(`[data-row="${targetRow}"][data-col="${targetCol}"]`) as HTMLInputElement | HTMLSelectElement | null | undefined;
            if (cellElement && !cellElement.disabled) {
                cellElement.focus();
                if (cellElement instanceof HTMLInputElement) {
                    if (dCol === 1) cellElement.setSelectionRange(0, 0);
                    else if (dCol === -1) cellElement.setSelectionRange(cellElement.value.length, cellElement.value.length);
                    else cellElement.select();
                }
                break;
            }
        }
    };

    return (
        <div className="" onClick={closeContextMenu}>
            {newRowFunction &&
                <div className="table-controls">
                    <button onClick={() => handleAddRow()}>+ Add Item</button>
                </div>
            }

            <div
                className={`table-wrapper ${stickyHeader ? 'table-wrapper-sticky' : ''}`}
                ref={wrapperRef}
                style={{
                    scrollbarWidth: 'none',
                    msOverflowStyle: 'none',
                    ...(stickyHeader && fitHeight !== null ? { maxHeight: `${fitHeight}px` } : {}),
                }}
            >
                <table className="custom-table">
                    <colgroup>
                        {columns.map((col, idx) => (
                            <col key={col.key} style={{ width: colWidth(col, idx) }} />
                        ))}
                    </colgroup>
                    <thead>
                        <tr>
                            {columns.map((col, index) => (
                                <th
                                    key={col.key}
                                    data-col-key={col.key}
                                    aria-sort={sortConfig?.key === col.key ? (sortConfig.direction === 'asc' ? 'ascending' : 'descending') : undefined}
                                    draggable={isHandleDragging}
                                    onDragStart={(e) => handleDragStart(e, index)}
                                    onDragOver={(e) => handleDragOver(e, index)}
                                    onDrop={() => handleDrop(index)}
                                    onDragEnd={resetDragState}
                                    onContextMenu={(e) => handleContextMenu(e, col.key)}
                                    className={`table-th ${col.type === 'image' ? 'th-image' : ''} ${stickyHeader ? 'th-sticky' : ''} ${frozenClass(index)} ${draggedIdx === index ? 'dragging-active' : ''} ${getDropIndicatorClass(index)}`}
                                    style={frozenStyle(index)}
                                >
                                    <div className="th-content-wrapper">
                                        <button
                                            type="button"
                                            className={`th-sort-btn ${sortConfig?.key === col.key ? 'sort-active' : ''}`}
                                            onClick={(e) => handleSortClick(e, col.key)}
                                            title="Sort by this column"
                                        >
                                            <span className="th-text">{col.label}</span>
                                            <span className="sort-indicator" aria-hidden="true">
                                                {sortConfig?.key === col.key ? (sortConfig!.direction === 'asc' ? '▲' : '▼') : '⇅'}
                                            </span>
                                        </button>
                                        <div className="grid-drag-handle" aria-hidden="true" draggable onMouseDown={() => setIsHandleDragging(true)} onMouseUp={() => setIsHandleDragging(false)}>⋮⋮</div>
                                    </div>
                                    <div
                                        className="col-resize-handle"
                                        aria-hidden="true"
                                        onPointerDown={(e) => handleResizeStart(e, col.key)}
                                        onDoubleClick={(e) => handleResizeDoubleClick(e, col.key, col.label)}
                                    />
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {renderedRows.map((row, rowIndex) => {
                            const isRowParent = isParent(row.id);

                            return (
                                <tr key={rowKeys.get(row) ?? row.id} data-row-id={row.id} className="table-tr">
                                    {columns.map((col, colIndex) => {
                                        const span = mergeSpans.get(col.key)?.[rowIndex] ?? 1;
                                        if (span === 0) return null; // covered by the merged cell above
                                        return (
                                            <TableCell
                                                key={col.key}
                                                row={row}
                                                col={col}
                                                rowIndex={rowIndex}
                                                colIndex={colIndex}
                                                span={span}
                                                isRowParent={isRowParent}
                                                treeColumn={isTree && colIndex === treeColumnIndex}
                                                filtering={!!filterSets}
                                                className={`${frozenClass(colIndex)} ${getDropIndicatorClass(colIndex)}`}
                                                style={frozenStyle(colIndex)}
                                                onToggleExpand={toggleExpand}
                                                onCellChange={handleCellChange}
                                                onNumberCommit={handleNumberBlur}
                                                onCellKeyDown={handleCellKeyDown}
                                                onShowProblem={showProblemTip}
                                                onHideProblem={hideProblemTip}
                                                selected={selection.isSelected(rowIndex, colIndex)}
                                                onSelectMouseDown={selection.onCellMouseDown}
                                                onSelectMouseEnter={selection.onCellMouseEnter}
                                                onSelectFocus={selection.onCellFocus}
                                            />
                                        );
                                    })}
                                </tr>
                            );
                        })}
                        {visibleData.length === 0 && (
                            <tr>
                                <td colSpan={columns.length} style={{ padding: '24px', textAlign: 'center', color: '#64748b' }}>
                                    {filterSets ? 'No items match' : 'No items in table'}
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            <ProblemTip tip={problemTip} />

            {/* Synced Bottom Horizontal Scrollbar */}
            <div
                ref={bottomScrollRef}
                className="table-hscroll overflow-x-auto sticky bottom-0 z-20 bg-zinc-900/40 backdrop-blur-sm border-t border-zinc-800/60"
                style={{ height: '14px', marginTop: '2px' }}
            >
                <div style={{ width: `${tableWidth}px`, height: '1px' }} />
            </div>

            {contextMenu.visible && (
                <div ref={contextMenuRef} className="context-menu" style={{ top: contextMenu.y, left: contextMenu.x }} onClick={(e) => e.stopPropagation()}>
                    <button onClick={() => { if (contextMenu.columnIndex > 0) moveColumn(contextMenu.columnIndex, contextMenu.columnIndex - 1); closeContextMenu(); }} disabled={contextMenu.columnIndex === 0}>Move Left</button>
                    <button onClick={() => { if (contextMenu.columnIndex < columns.length - 1) moveColumn(contextMenu.columnIndex, contextMenu.columnIndex + 1); closeContextMenu(); }} disabled={contextMenu.columnIndex === columns.length - 1}>Move Right</button>
                    {storageKey && (
                        <>
                            <button onClick={() => setShowColumnsList((open) => !open)} aria-expanded={showColumnsList}>
                                Columns… {showColumnsList ? "▴" : "▾"}
                            </button>
                            {showColumnsList && (
                                <div role="group" aria-label="Shown columns" className="max-h-64 overflow-y-auto px-2 pb-1">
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
                                                {col.label}
                                            </label>
                                        );
                                    })}
                                </div>
                            )}
                            <button onClick={resetColumns}>Reset columns</button>
                        </>
                    )}
                </div>
            )}
        </div>
    );
}

export default Table;