/**
 * "Previous / next problem": moves to the red cell (Table's .cell-problem)
 * before or after the selected one, in the table's row order, and selects it
 * in the grid (as a click would) so its problem shows and typing edits it.
 * Wraps around at the ends. Only cells on screen count (not the insides of
 * collapsed assemblies).
 */

/**
 * Selects a cell of the shared Table's grid as a click on it would: the grid
 * has no other way in (its text cells have no input until editing). The
 * press ends at once, so nothing is dragged.
 */
export function selectGridCell(cell: HTMLElement): void {
  cell.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0, view: window }));
  window.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, button: 0, view: window }));
}

/** The problem cell moved to last (the selection may have moved since). */
let lastCell: HTMLElement | null = null;

export function goToProblemCell(direction: 1 | -1, within: ParentNode = document): boolean {
  const cells = Array.from(within.querySelectorAll<HTMLElement>(".cell-problem"));
  if (cells.length === 0) return false;
  const active = within.querySelector<HTMLElement>(".cell-active");
  let current = active ? cells.indexOf(active) : -1;
  if (current === -1 && !active && lastCell) current = cells.indexOf(lastCell);
  let index: number;
  if (current !== -1) {
    index = (current + direction + cells.length) % cells.length;
  } else if (active) {
    // Another cell is selected: the first problem after (or before) it.
    const after = cells.findIndex((c) => !!(active.compareDocumentPosition(c) & Node.DOCUMENT_POSITION_FOLLOWING));
    index = direction === 1 ? (after === -1 ? 0 : after) : (after === -1 ? cells.length - 1 : (after - 1 + cells.length) % cells.length);
  } else {
    index = direction === 1 ? 0 : cells.length - 1;
  }
  const cell = cells[index];
  lastCell = cell;
  cell.scrollIntoView({ block: "center", inline: "nearest" });
  selectGridCell(cell);
  return true;
}
