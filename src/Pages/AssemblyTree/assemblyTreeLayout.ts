/**
 * The assembly tree diagram's layout (AssemblyTreePage): where each box, part
 * label and line goes, from a loaded BOM tree. Pure, so it's tested without a
 * browser.
 *
 * Shape (an org chart, left to right):
 * - an assembly is a box; its sub-assemblies sit in a row below it, fed by a
 *   horizontal connector;
 * - its parts aren't boxed: they're labels hanging off a vertical line that
 *   runs down from the box's left side, each with a short tick. When an
 *   assembly has both, its parts' column comes first and its sub-assemblies
 *   to the right of it.
 */
import { bomOf, isBoughtAssembly, type BomTree } from "../../util/bomTree";
import { isPurchasedPart } from "../../util/Models";

export const BOX_W = 184;
export const BOX_H = 46;
export const PART_W = 196;
export const PART_ROW = 22;
/** The parts' line, from the box's left edge. */
const LINE_INSET = 14;
const TICK = 12;
const LABEL_GAP = 4;
const PARTS_TOP = 10;
const GAP_X = 28;
/** From a box's bottom to its connector, and from the connector to the children. */
const BUS_GAP = 22;

export interface TreeBox {
  key: string;
  bomId: string;
  x: number;
  y: number;
  catalogNumber: string;
  /** Shown under the number when it says more than the number. */
  name: string;
  quantity: number;
  root: boolean;
  /** Bought whole: its insides aren't drawn. */
  bought: boolean;
  /** Listed by its parent but not in the database. */
  missing: boolean;
}

export interface TreePart {
  key: string;
  partId: string;
  x: number;
  y: number;
  catalogNumber: string;
  name: string;
  quantity: number;
  purchased: boolean;
}

/** A straight line from (x1, y1) to (x2, y2). */
export type TreeLine = [number, number, number, number];

export interface TreeLayout {
  width: number;
  height: number;
  boxes: TreeBox[];
  parts: TreePart[];
  lines: TreeLine[];
}

export interface LayoutOptions {
  /** Leave out bought parts (Standard Content, marked standard, vendor). */
  hidePurchased?: boolean;
}

/** Catalog-number order, numbers within the text compared as numbers; items without one last. */
export function byCatalogNumber(a: { catalogNumber: string; name: string }, b: { catalogNumber: string; name: string }): number {
  if (!a.catalogNumber !== !b.catalogNumber) return a.catalogNumber ? -1 : 1;
  return (
    a.catalogNumber.localeCompare(b.catalogNumber, undefined, { numeric: true }) ||
    a.name.localeCompare(b.name, undefined, { numeric: true })
  );
}

/** The name, unless it only repeats the catalog number. */
function extraName(name: string | undefined, catalogNumber: string): string {
  const n = (name ?? "").trim();
  return n === catalogNumber.trim() ? "" : n;
}

/** A subtree laid out at (0, 0): its items, size and box centre. */
interface Block {
  width: number;
  height: number;
  boxCx: number;
  boxes: TreeBox[];
  parts: TreePart[];
  lines: TreeLine[];
}

function shift(block: Block, dx: number, dy: number): Block {
  return {
    ...block,
    boxCx: block.boxCx + dx,
    boxes: block.boxes.map((b) => ({ ...b, x: b.x + dx, y: b.y + dy })),
    parts: block.parts.map((p) => ({ ...p, x: p.x + dx, y: p.y + dy })),
    lines: block.lines.map(([x1, y1, x2, y2]) => [x1 + dx, y1 + dy, x2 + dx, y2 + dy] as TreeLine),
  };
}

export function layoutTree(tree: BomTree, options: LayoutOptions = {}): TreeLayout {
  let seq = 0;

  const layoutBom = (bomId: string, quantity: number, path: string[]): Block => {
    const bom = bomOf(tree, bomId);
    const root = path.length === 0;
    const catalogNumber = bom?.catalogNumber?.trim() || "";
    const box: TreeBox = {
      key: `b${seq++}`,
      bomId,
      x: 0,
      y: 0,
      catalogNumber,
      name: extraName(bom?.name || (bom ? "" : bomId), catalogNumber),
      quantity,
      root,
      bought: !root && isBoughtAssembly(bom),
      missing: !bom,
    };
    // Not opened: missing, bought whole, or containing itself.
    const open = bom && !box.bought && !path.includes(bomId);
    const subPath = [...path, bomId];

    const partList: TreePart[] = open
      ? (bom.parts || [])
          .map((p) => {
            const part = tree.parts.get(p.partID);
            const number = part?.catalogNumber?.trim() || "";
            return {
              key: `p${seq++}`,
              partId: p.partID,
              x: 0,
              y: 0,
              catalogNumber: number,
              name: extraName(part?.name || p.partID, number),
              quantity: p.quantity ?? 1,
              purchased: isPurchasedPart(part),
            };
          })
          .filter((p) => !(options.hidePurchased && p.purchased))
          .sort((a, b) => Number(a.purchased) - Number(b.purchased) || byCatalogNumber(a, b))
      : [];

    const subs = open
      ? (bom.subAssemblies || [])
          .map((s) => {
            const sub = bomOf(tree, s.bomID);
            return { s, sort: { catalogNumber: sub?.catalogNumber?.trim() || "", name: sub?.name || s.bomID } };
          })
          .sort((a, b) => byCatalogNumber(a.sort, b.sort))
          .map(({ s }) => layoutBom(s.bomID, s.quantity ?? 1, subPath))
      : [];

    const lines: TreeLine[] = [];
    const boxes: TreeBox[] = [box];
    const parts: TreePart[] = [];

    // Parts: a vertical line down from the box's left side, a tick to each label.
    const partsColW = partList.length > 0 ? LINE_INSET + TICK + LABEL_GAP + PART_W : 0;
    let partsBottom = BOX_H;
    if (partList.length > 0) {
      const lineX = LINE_INSET;
      const rowY = (i: number) => BOX_H + PARTS_TOP + i * PART_ROW + PART_ROW / 2;
      partList.forEach((p, i) => {
        lines.push([lineX, rowY(i), lineX + TICK, rowY(i)]);
        parts.push({ ...p, x: lineX + TICK + LABEL_GAP, y: rowY(i) - PART_ROW / 2 });
      });
      lines.push([lineX, BOX_H, lineX, rowY(partList.length - 1)]);
      partsBottom = BOX_H + PARTS_TOP + partList.length * PART_ROW;
    }

    if (subs.length === 0) {
      return { width: Math.max(BOX_W, partsColW), height: partsBottom, boxCx: BOX_W / 2, boxes, parts, lines };
    }

    // Sub-assemblies in a row (after the parts' column), fed by one connector.
    const childY = BOX_H + 2 * BUS_GAP;
    let x = partsColW > 0 ? partsColW + GAP_X : 0;
    const placed = subs.map((block) => {
      const at = shift(block, x, childY);
      x += block.width + GAP_X;
      return at;
    });
    const rowRight = x - GAP_X;

    // Without parts the box is centred over its children's boxes.
    if (partsColW === 0) {
      const mid = (placed[0].boxCx + placed[placed.length - 1].boxCx) / 2;
      const boxX = Math.max(0, mid - BOX_W / 2);
      box.x = boxX;
    }
    const boxCx = box.x + BOX_W / 2;
    let busY: number;
    if (partsColW === 0) {
      // From the box's bottom, across to the children.
      busY = BOX_H + BUS_GAP;
      lines.push([boxCx, BOX_H, boxCx, busY]);
      const xs = [boxCx, ...placed.map((p) => p.boxCx)];
      lines.push([Math.min(...xs), busY, Math.max(...xs), busY]);
    } else {
      // From the box's right side (its bottom has the parts' line), over the
      // parts to the children on the right.
      busY = BOX_H / 2;
      lines.push([box.x + BOX_W, busY, Math.max(...placed.map((p) => p.boxCx)), busY]);
    }
    for (const p of placed) {
      lines.push([p.boxCx, busY, p.boxCx, childY]);
      boxes.push(...p.boxes);
      parts.push(...p.parts);
      lines.push(...p.lines);
    }

    return {
      width: Math.max(rowRight, box.x + BOX_W, partsColW),
      height: Math.max(partsBottom, childY + Math.max(...subs.map((s) => s.height))),
      boxCx,
      boxes,
      parts,
      lines,
    };
  };

  const block = layoutBom(tree.rootId, 1, []);
  return { width: block.width, height: block.height, boxes: block.boxes, parts: block.parts, lines: block.lines };
}
