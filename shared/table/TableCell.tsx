import type { CSSProperties, MouseEvent } from "react";
import { AuthenticatedImage } from "../components/AuthenticatedImage";
import type { ColumnConfig, RowData } from "./Table";
import CellEditor from "./grid/CellEditor";
import type { EditingCell, EditMove } from "./grid/useGrid";
import { TREE_INDENT } from "./tableLayout";
import type { RenderRow } from "./visibleRows";
import { strings } from "./table.strings";
import { WarnIcon } from "./WarnIcon";

/** What a collapsed assembly hides: problem parts and unsaved edits anywhere under it. */
export interface HiddenBelow {
    problems: { id: string; name: string; text: string }[];
    edits: number;
}

interface TableCellProps<T extends RowData> {
    row: RenderRow<T>;
    col: ColumnConfig<T>;
    rowIndex: number;
    colIndex: number;
    /** Rows this cell spans (merged cells, mergeKey). */
    span: number;
    isRowParent: boolean;
    /** Children under this row (shown next to an assembly's name). */
    childCount: number;
    /** This column shows the tree: the row's indent and its expand toggle (treeColumnIndex). */
    treeColumn: boolean;
    /** A row filter is on: expanding and collapsing is off. */
    filtering: boolean;
    /** Frozen-column and drop-indicator classes. */
    className: string;
    style: CSSProperties | undefined;
    active: boolean;
    selected: boolean;
    fillPreview: boolean;
    fillHandle: boolean;
    editing: EditingCell | null;
    locked: boolean;
    hidden?: HiddenBelow;
    onToggleExpand: (rowId: string, e: MouseEvent) => void;
    onShowProblem: (cell: HTMLElement, text: string) => void;
    onHideProblem: () => void;
    onMouseDown: (e: MouseEvent, rowIndex: number, colIndex: number) => void;
    onMouseEnter: (rowIndex: number, colIndex: number) => void;
    onDoubleClick: (rowIndex: number, colIndex: number) => void;
    onFillHandleMouseDown: (e: MouseEvent) => void;
    onEditorText: (text: string) => void;
    onFinishEdit: (commit: boolean, move?: EditMove) => void;
    onToggleBoolean: (rowIndex: number, colIndex: number) => void;
    onReveal: (rowIds: string[]) => void;
    /** The row's mark (Table's rowMark), as a small pill before the text: only in the name column. */
    markTag?: string;
}

const Chevron = ({ open }: { open: boolean }) => (
    <svg className={`expand-chevron${open ? " open" : ""}`} viewBox="0 0 16 16" aria-hidden="true">
        <path d="M6 4l4 4-4 4" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
);

const isEmpty = (v: unknown) => v === null || v === undefined || v === "";

/**
 * One cell of a Table row, drawn as text (Excel-like: no always-on inputs);
 * its editor opens only while it's being edited. Buttons, ticks and pictures
 * work straight away. The tree column also holds the row's indent, its
 * expand arrow, an assembly's child count and, when it's collapsed, badges
 * for problems and unsaved edits under it.
 */
export default function TableCell<T extends RowData>({
    row, col, rowIndex, colIndex, span, isRowParent, childCount, treeColumn, filtering, className, style,
    active, selected, fillPreview, fillHandle, editing, locked, hidden,
    onToggleExpand, onShowProblem, onHideProblem, onMouseDown, onMouseEnter, onDoubleClick, onFillHandleMouseDown,
    onEditorText, onFinishEdit, onToggleBoolean, onReveal, markTag,
}: TableCellProps<T>) {
    const value = (row as unknown as Record<string, unknown>)[col.key];
    const cellProblem = col.problem?.(row);
    const modified = col.isModified?.(row) ?? false;
    const placeholder = col.placeholder?.(row);
    const t = strings.useT();

    // What the cell shows (the column's `display`, e.g. a translated word); the value itself is unchanged.
    const text = (() => {
        if (col.type === "number" && col.blankZero && (value === 0 || value === "0" || value == null || value === "")) return "";
        if (isEmpty(value)) return "";
        return col.display ? col.display(String(value), row) : String(value);
    })();
    // Free text takes its own direction (a Hebrew name, or `90°, 1/8"`), whatever the page's.
    const textDir = col.type === "string" || col.type === "select" ? "auto" : undefined;

    const content = (() => {
        if (editing) {
            const kind = col.type === "select" ? "select" : col.type === "number" ? "number" : "text";
            return (
                <CellEditor
                    kind={kind}
                    initial={editing.text}
                    mode={editing.mode}
                    options={col.rowOptions?.(row) ?? col.options}
                    optionLabel={col.display ? (o) => col.display!(o, row) : undefined}
                    onText={onEditorText}
                    onFinish={onFinishEdit}
                />
            );
        }
        switch (col.type) {
            case "image":
                return (
                    <span className="cell-thumb">
                        <AuthenticatedImage src={value as string} alt={col.label || t("image")} className="w-full h-full object-cover" />
                    </span>
                );
            case "button":
                return (
                    <button
                        type="button"
                        onClick={(e) => { e.stopPropagation(); col.onButtonClick?.(row); }}
                        disabled={col.isDisabled?.(row) ?? false}
                        // The whole label on hover, for a label the column cuts short.
                        title={col.buttonTitle ?? (col.rowButtonText?.(row) || col.buttonText || t("action"))}
                        className={`cell-btn ${col.rowButtonClass?.(row) ?? ""}`.trim()}
                    >
                        <span className="cell-btn-text">{col.rowButtonText?.(row) || col.buttonText || t("action")}</span>
                    </button>
                );
            case "boolean":
                return (
                    <input
                        type="checkbox"
                        checked={!!value}
                        onChange={() => onToggleBoolean(rowIndex, colIndex)}
                        className="cell-checkbox"
                        disabled={locked}
                        tabIndex={-1}
                        aria-label={col.label}
                    />
                );
            case "select": {
                if (!text) return cellProblem ? <span className="cell-missing"><WarnIcon />{t("missing")}</span> : <span className="cell-empty">{placeholder ?? "—"}</span>;
                const tone = col.valueClass?.(value as string | number);
                return (
                    <span className={tone ? `cell-pill ${tone}` : "cell-text"} dir={textDir}>
                        {cellProblem && <WarnIcon />}{text}
                    </span>
                );
            }
            default:
                if (!text) return cellProblem ? <span className="cell-missing"><WarnIcon />{t("missing")}</span> : <span className="cell-empty">{placeholder ?? "—"}</span>;
                return <span className="cell-text" dir={textDir}>{cellProblem && <WarnIcon />}{text}</span>;
        }
    })();

    const classes = [
        "table-td",
        `type-${col.type}`,
        className,
        locked && col.type !== "button" && col.type !== "image" ? "cell-disabled" : "",
        modified ? "cell-modified" : "",
        cellProblem ? "cell-problem" : "",
        selected ? "cell-selected" : "",
        active ? "cell-active" : "",
        editing ? "cell-editing" : "",
        fillPreview ? "cell-fill-preview" : "",
    ].filter(Boolean).join(" ");

    return (
        <td
            data-col-key={col.key}
            data-r={rowIndex}
            data-c={colIndex}
            role="gridcell"
            aria-selected={selected || active}
            aria-readonly={locked || undefined}
            // The full text on hover, for a long value the cell cuts short (a problem note shows its own).
            title={cellProblem || editing ? undefined : col.cellTitle?.(row) ?? ((col.type === "string" || col.type === "select" || col.type === "number") && text ? text : undefined)}
            rowSpan={span > 1 ? span : undefined}
            style={style}
            onMouseDown={(e) => onMouseDown(e, rowIndex, colIndex)}
            onMouseEnter={(e) => {
                if (cellProblem) onShowProblem(e.currentTarget, cellProblem);
                onMouseEnter(rowIndex, colIndex);
            }}
            onMouseLeave={cellProblem ? () => onHideProblem() : undefined}
            onDoubleClick={() => onDoubleClick(rowIndex, colIndex)}
            className={classes}>
            <div
                className={`td-content-wrapper${col.type === "image" || col.type === "button" || col.type === "boolean" ? " justify-center" : ""}`}
                style={treeColumn ? { paddingLeft: `${row.level * TREE_INDENT}px` } : {}}>
                {treeColumn && Array.from({ length: row.level }, (_, d) => (
                    <span key={d} className="tree-guide" style={{ left: `${d * TREE_INDENT + 18}px` }} aria-hidden="true" />
                ))}
                {treeColumn && isRowParent && (
                    <button
                        className="expand-toggle"
                        onClick={(e) => onToggleExpand(row.id, e)}
                        disabled={filtering}
                        aria-label={row.open ? t("collapse") : t("expand")}
                        aria-expanded={row.open}
                        title={filtering ? t("clearSearchToExpand") : undefined}
                    >
                        <Chevron open={row.open} />
                    </button>
                )}
                {treeColumn && !isRowParent && <span className="expand-placeholder" />}
                {markTag && <span className="row-mark-tag">{markTag}</span>}
                {content}
                {treeColumn && isRowParent && !editing && <span className="tree-count" title={t("itemsUnder", { n: childCount })}>{childCount}</span>}
                {treeColumn && hidden && hidden.problems.length > 0 && !editing && (
                    <button
                        type="button"
                        className="tree-badge warn"
                        onClick={(e) => { e.stopPropagation(); onHideProblem(); onReveal(hidden.problems.map((p) => p.id)); }}
                        onMouseEnter={(e) => {
                            e.stopPropagation();
                            const n = hidden.problems.length;
                            const list = hidden.problems.map((p) => `• ${p.name}: ${p.text}`).join("\n");
                            onShowProblem(e.currentTarget, n === 1 ? t("problemsInsideOne", { list }) : t("problemsInsideMany", { n, list }));
                        }}
                        onMouseLeave={onHideProblem}
                        aria-label={t("problemsInsideLabel", { n: hidden.problems.length })}
                    >
                        <WarnIcon />{hidden.problems.length}
                    </button>
                )}
                {treeColumn && hidden && hidden.edits > 0 && !editing && (
                    <span className="tree-badge edit" title={hidden.edits === 1 ? t("editsInsideOne") : t("editsInsideMany", { n: hidden.edits })}>✎ {hidden.edits}</span>
                )}
            </div>
            {fillHandle && <span className="fill-handle" onMouseDown={onFillHandleMouseDown} title={t("dragToFill")} aria-hidden="true" />}
        </td>
    );
}
