/**
 * The assembly tree diagram's layout (AssemblyTreePage): where each box, part
 * label, image and line goes, from a loaded BOM tree. Pure (text is measured
 * by a function the page passes), so it's tested without a browser.
 *
 * The shape copies the reference drawing (an org chart, left to right):
 * - an assembly is a box, centred over its sub-assemblies, which sit in a row
 *   below it on one horizontal connector;
 * - parts aren't boxed: they're labels hanging off a vertical line, each with
 *   a short tick. An assembly without sub-assemblies drops the line from its
 *   box; one with sub-assemblies runs it from the box's left side down beside
 *   the sub-assembly row (its parts come first, to the left); the top
 *   assembly's line runs down the far left, its parts below everything.
 */
import { bomOf, isBoughtAssembly, type BomTree } from "../util/bom/bomTree";
import { isPurchasedPart } from "../util/misc/models";
import { recordImageSrc } from "../util/parts/recordImage";

/**
 * An assembly box is sized to what it holds: its two text lines (catalog
 * number, name; fixed line heights in assemblyTree.css) and its image, with
 * padding inside the border (the root's border is 2 px, so 2 px is kept on
 * every box). BOX_W is the narrowest a box gets.
 */
export const BOX_W = 184;
export const BOX_IMAGE = 40;
/** Between a box's text and its image. */
export const BOX_IMAGE_GAP = 8;
export const BOX_PAD_X = 10;
export const BOX_PAD_Y = 7;
/** The widest box border (the root's). */
export const BOX_BORDER = 2;
/** Line heights of a box's catalog number and name (assemblyTree.css). */
export const BOX_LINE_NUMBER = 18;
export const BOX_LINE_NAME = 15;
const BOX_TEXT_H = BOX_LINE_NUMBER + BOX_LINE_NAME;
export const BOX_H = BOX_TEXT_H + 2 * (BOX_PAD_Y + BOX_BORDER);
/** Height of a box showing its image (right of its text). */
export const BOX_H_IMAGE = Math.max(BOX_TEXT_H, BOX_IMAGE) + 2 * (BOX_PAD_Y + BOX_BORDER);
/** The widest a part's text gets when long names are off (then cut, with a tooltip). */
const PART_W = 200;
const PART_ROW = 22;
const PART_ROW_IMAGE = 32;
export const PART_IMAGE = 28;
/** Between a part's text and its image. */
export const PART_IMAGE_GAP = 6;
/** Between the parts of a part label (number, name, quantity). */
const PART_TEXT_GAP = 6;
/** A part's warning icon and the gap after it (only when it has a problem). */
const PART_WARN_W = 16;
/** A leaf's parts' line, from the box's left edge. */
const LINE_INSET = 14;
const TICK = 12;
const LABEL_GAP = 4;
const PARTS_TOP = 10;
const GAP_X = 28;
/** From a box's bottom to its connector, and from the connector to the children. */
const BUS_GAP = 22;
/** The top's long parts' line: from the left edge, and below the rest. */
const ROOT_LINE_X = 4;
const ROOT_PARTS_GAP = 18;

interface TreeBox {
  key: string;
  bomId: string;
  x: number;
  y: number;
  w: number;
  h: number;
  catalogNumber: string;
  /** Shown under the number when it says more than the number. */
  name: string;
  quantity: number;
  root: boolean;
  /** Bought whole: its insides aren't drawn. */
  bought: boolean;
  /** Listed by its parent but not in the database. */
  missing: boolean;
  /** "" when images are off or it has none. */
  imageSrc: string;
  /** What's wrong with it ("" for nothing): a warning icon, the text on hover. */
  problem: string;
}

interface TreePart {
  key: string;
  partId: string;
  x: number;
  y: number;
  /** The text's width (the image, when shown, follows it). */
  w: number;
  h: number;
  catalogNumber: string;
  name: string;
  quantity: number;
  purchased: boolean;
  /** "" when images are off or it has none. */
  imageSrc: string;
  /** What's wrong with it ("" for nothing): a warning icon, the text on hover. */
  problem: string;
}

/** A straight line from (x1, y1) to (x2, y2). */
type TreeLine = [number, number, number, number];

export interface TreeLayout {
  width: number;
  height: number;
  boxes: TreeBox[];
  parts: TreePart[];
  lines: TreeLine[];
  /** How many bought/standard items "Hide bought/standard items" left out (parts and whole sub-assemblies). */
  hidden: number;
}

/** Which text is measured: sizes differ (assemblyTree.css). */
export type TextKind = "boxNumber" | "boxName" | "partNumber" | "partName" | "qty";

export interface LayoutOptions {
  /**
   * Leave out bought/standard items: parts and whole sub-assemblies whose part
   * type is Standard or Purchased (isBoughtType), with everything under them.
   */
  hidePurchased?: boolean;
  /** Full names: boxes and part labels grow to fit them. */
  longNames?: boolean;
  assemblyImages?: boolean;
  partImages?: boolean;
  /** Width of a text in px; the page measures with the real font. */
  measure?: (text: string, kind: TextKind) => number;
}

const FONT_PX: Record<TextKind, number> = { boxNumber: 13.6, boxName: 11.5, partNumber: 12, partName: 12, qty: 12 };
/** A rough measure (tests): average character widths. */
const roughMeasure = (text: string, kind: TextKind) => text.length * FONT_PX[kind] * 0.56;

/** The diagram's zoom range. */
const MIN_ZOOM = 0.1;
const MAX_ZOOM = 2;
export const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round(z * 100) / 100));

/**
 * "Fit"'s zoom for a diagram `width` wide in `available` px: never past 100%,
 * rounded down so it never needs a sideways scroll. 1 means the 100% button
 * would do the same, so it isn't shown.
 */
export function fitZoomFor(available: number, width: number): number {
  return clampZoom(Math.floor(Math.min(1, available / width) * 100) / 100);
}

/** Catalog-number order, numbers within the text compared as numbers; items without one last. */
function byCatalogNumber(a: { catalogNumber: string; name: string }, b: { catalogNumber: string; name: string }): number {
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

/** What a part label shows after its number. */
export const quantityText = (quantity: number) => (quantity > 1 ? `×${quantity}` : "");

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

/** A part as the diagram needs it, from any source (database or the panel's Onshape BOM). */
export interface TreeInputPart {
  id: string;
  catalogNumber: string;
  name: string;
  quantity: number;
  /** Bought (Standard Content, marked standard, vendor): "Hide standard parts" leaves it out. */
  purchased: boolean;
  /** "" for none. */
  imageSrc: string;
  /** What's wrong with it (the panel's row problems): a warning icon, the text on hover. */
  problem?: string;
}

/** An assembly as the diagram needs it, with everything under it. */
export interface TreeInput {
  id: string;
  catalogNumber: string;
  name: string;
  quantity: number;
  /** Bought whole: drawn dashed, its insides aren't shown. */
  bought: boolean;
  /** Listed but not saved: drawn dashed, not a link. */
  missing: boolean;
  /** "" for none. */
  imageSrc: string;
  /** What's wrong with it (the panel's row problems): a warning icon, the text on hover. */
  problem?: string;
  parts: TreeInputPart[];
  subs: TreeInput[];
}

/** The database tree (the website) as the diagram's input. */
export function treeInputFromBomTree(tree: BomTree): TreeInput {
  const node = (bomId: string, quantity: number, path: string[]): TreeInput => {
    const bom = bomOf(tree, bomId);
    const root = path.length === 0;
    const bought = !root && isBoughtAssembly(bom);
    // Not opened: missing, bought whole, or containing itself.
    const open = bom && !bought && !path.includes(bomId);
    return {
      id: bomId,
      catalogNumber: bom?.catalogNumber?.trim() || "",
      name: bom?.name || (bom ? "" : bomId),
      quantity,
      bought,
      missing: !bom,
      imageSrc: recordImageSrc(bom),
      parts: open
        ? (bom.parts || []).map((p) => {
            const part = tree.parts.get(p.partID);
            return {
              id: p.partID,
              catalogNumber: part?.catalogNumber?.trim() || "",
              name: part?.name || p.partID,
              quantity: p.quantity ?? 1,
              purchased: isPurchasedPart(part),
              imageSrc: recordImageSrc(part),
            };
          })
        : [],
      subs: open ? (bom.subAssemblies || []).map((s) => node(s.bomID, s.quantity ?? 1, [...path, bomId])) : [],
    };
  };
  return node(tree.rootId, 1, []);
}

/** The diagram of a tree from any source (treeInputFromBomTree, or the panel's rows). */
export function layoutTreeInput(rootInput: TreeInput, options: LayoutOptions = {}): TreeLayout {
  const measure = options.measure ?? roughMeasure;
  const boxH = options.assemblyImages ? BOX_H_IMAGE : BOX_H;
  const rowH = options.partImages ? PART_ROW_IMAGE : PART_ROW;
  let seq = 0;
  let hidden = 0;
  /** Left out by hidePurchased (counted for the "hidden" note). */
  const hide = (bought: boolean) => {
    if (!options.hidePurchased || !bought) return false;
    hidden++;
    return true;
  };

  const boxWidth = (catalogNumber: string, name: string, quantity: number, image: boolean) => {
    const imageW = image ? BOX_IMAGE + BOX_IMAGE_GAP : 0;
    if (!options.longNames) return BOX_W + imageW;
    const q = quantityText(quantity);
    const numberW = measure(catalogNumber || name, "boxNumber") + (q ? measure(` ${q}`, "boxNumber") : 0);
    const nameW = catalogNumber && name ? measure(name, "boxName") : 0;
    return Math.max(BOX_W, Math.ceil(2 * (BOX_PAD_X + BOX_BORDER) + imageW + Math.max(numberW, nameW) + 4)); // + rounding slack
  };

  const partTextWidth = (p: { catalogNumber: string; name: string; quantity: number; problem: string }) => {
    const pieces = [
      p.catalogNumber ? measure(p.catalogNumber, "partNumber") : 0,
      p.name ? measure(p.name, "partName") : 0,
      p.quantity > 1 ? measure(quantityText(p.quantity), "qty") : 0,
    ].filter((w) => w > 0);
    const w = Math.ceil(pieces.reduce((a, b) => a + b, 0) + PART_TEXT_GAP * (pieces.length - 1) + 6); // + rounding slack
    // The warning icon comes on top of the text's room (short names: the text gets cut, not the icon).
    return (options.longNames ? w : Math.min(PART_W, w)) + (p.problem ? PART_WARN_W : 0);
  };

  /** Parts as labels on a line at x = lineX, rows from y = top. */
  const hangParts = (partList: TreePart[], lineX: number, top: number, lines: TreeLine[], parts: TreePart[]) => {
    const rowY = (i: number) => top + i * rowH + rowH / 2;
    partList.forEach((p, i) => {
      lines.push([lineX, rowY(i), lineX + TICK, rowY(i)]);
      parts.push({ ...p, x: lineX + TICK + LABEL_GAP, y: rowY(i) - rowH / 2 });
    });
    return { lastRowY: rowY(partList.length - 1), bottom: top + partList.length * rowH };
  };
  const columnWidth = (partList: TreePart[]) =>
    TICK + LABEL_GAP + Math.max(...partList.map((p) => p.w + (p.imageSrc ? PART_IMAGE_GAP + PART_IMAGE : 0)));

  const layoutNode = (input: TreeInput, root: boolean): Block => {
    const catalogNumber = input.catalogNumber.trim();
    const name = extraName(input.name, catalogNumber);
    const quantity = input.quantity;
    const imageSrc = options.assemblyImages ? input.imageSrc : "";
    const box: TreeBox = {
      key: `b${seq++}`,
      bomId: input.id,
      x: 0,
      y: 0,
      w: boxWidth(catalogNumber, name, quantity, !!imageSrc),
      h: boxH,
      catalogNumber,
      name,
      quantity,
      root,
      bought: !root && input.bought,
      missing: input.missing,
      imageSrc,
      problem: input.problem?.trim() ?? "",
    };

    const partList: TreePart[] = input.parts
      .map((p) => {
        const number = p.catalogNumber.trim();
        const item = {
          key: `p${seq++}`,
          partId: p.id,
          x: 0,
          y: 0,
          w: 0,
          h: rowH,
          catalogNumber: number,
          name: extraName(p.name, number),
          quantity: p.quantity,
          purchased: p.purchased,
          imageSrc: options.partImages ? p.imageSrc : "",
          problem: p.problem?.trim() ?? "",
        };
        return { ...item, w: partTextWidth(item) };
      })
      .filter((p) => !hide(p.purchased))
      .sort((a, b) => Number(a.purchased) - Number(b.purchased) || byCatalogNumber(a, b));

    const subs = [...input.subs]
      .filter((sub) => !hide(sub.bought))
      .sort((a, b) => byCatalogNumber({ catalogNumber: a.catalogNumber.trim(), name: a.name }, { catalogNumber: b.catalogNumber.trim(), name: b.name }))
      .map((sub) => layoutNode(sub, false));

    const lines: TreeLine[] = [];
    const boxes: TreeBox[] = [box];
    const parts: TreePart[] = [];

    // No sub-assemblies: the parts' line drops from the box.
    if (subs.length === 0) {
      let bottom = boxH;
      let width = box.w;
      if (partList.length > 0) {
        const hung = hangParts(partList, LINE_INSET, boxH + PARTS_TOP, lines, parts);
        lines.push([LINE_INSET, boxH, LINE_INSET, hung.lastRowY]);
        bottom = hung.bottom;
        width = Math.max(width, LINE_INSET + columnWidth(partList));
      }
      return { width, height: bottom, boxCx: box.w / 2, boxes, parts, lines };
    }

    // Sub-assemblies in a row below the box, on one connector. A sub-assembly's
    // own parts come first, on a line beside the row; the top's go below it all.
    const childY = boxH + 2 * BUS_GAP;
    const sideParts = partList.length > 0 && !root;
    const rootParts = partList.length > 0 && root;
    const sideLineX = 0;
    let x = sideParts ? sideLineX + columnWidth(partList) + GAP_X : rootParts ? ROOT_LINE_X + TICK + GAP_X / 2 : 0;
    const rowLeft = x;
    const placed = subs.map((block) => {
      const at = shift(block, x, childY);
      x += block.width + GAP_X;
      return at;
    });
    const rowRight = x - GAP_X;

    // The box, centred over its sub-assemblies' boxes (never left of the row).
    const mid = (placed[0].boxCx + placed[placed.length - 1].boxCx) / 2;
    box.x = Math.max(rowLeft, mid - box.w / 2);
    const boxCx = box.x + box.w / 2;
    const busY = boxH + BUS_GAP;
    lines.push([boxCx, boxH, boxCx, busY]);
    const xs = [boxCx, ...placed.map((p) => p.boxCx)];
    lines.push([Math.min(...xs), busY, Math.max(...xs), busY]);
    for (const p of placed) {
      lines.push([p.boxCx, busY, p.boxCx, childY]);
      boxes.push(...p.boxes);
      parts.push(...p.parts);
      lines.push(...p.lines);
    }
    const childrenBottom = childY + Math.max(...subs.map((s) => s.height));
    let bottom = childrenBottom;
    let width = Math.max(rowRight, box.x + box.w);

    if (partList.length > 0) {
      // From the box's left side, across to the line, then down.
      const lineX = sideParts ? sideLineX : ROOT_LINE_X;
      const top = sideParts ? boxH + PARTS_TOP : childrenBottom + ROOT_PARTS_GAP;
      lines.push([lineX, boxH / 2, box.x, boxH / 2]);
      const hung = hangParts(partList, lineX, top, lines, parts);
      lines.push([lineX, boxH / 2, lineX, hung.lastRowY]);
      bottom = Math.max(bottom, hung.bottom);
      width = Math.max(width, lineX + columnWidth(partList));
    }

    return { width, height: bottom, boxCx, boxes, parts, lines };
  };

  const block = layoutNode(rootInput, true);
  return { width: block.width, height: block.height, boxes: block.boxes, parts: block.parts, lines: block.lines, hidden };
}
