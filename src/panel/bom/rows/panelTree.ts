/**
 * The panel's Tree mode: the assembly tree diagram (Pages/AssemblyTree) from
 * the rows the panel loaded from Onshape (with any edits not published yet),
 * not from the database, so it works before publishing.
 *
 * The rows are flat: items of the top assembly have no parent; a sub-assembly
 * used in several places has a row under each parent, all with its id, and
 * its contents are listed once under that id (treeLoader.expandTree).
 */
import type { TreeInput, TreeInputPart } from "../../../Pages/AssemblyTree/assemblyTreeLayout";
import type AssemblyBomRow from "../models/assemblyBomRow";

export interface PanelTreeRoot {
  name: string;
  catalogNumber: string;
  /** The top assembly's image ("" for none). */
  imageSrc: string;
}

/** Bought, not made: Standard Content, marked standard, or a vendor part (the server's rule). */
const isPurchasedRow = (row: AssemblyBomRow) => !!row.isStandardContent || !!row.markedStandard || !!row.vendor?.trim();

export function treeInputFromRows(rows: AssemblyBomRow[], root: PanelTreeRoot): TreeInput {
  const children = new Map<string | null, AssemblyBomRow[]>();
  for (const row of rows) {
    const parent = row.parentId ?? null;
    const list = children.get(parent);
    if (list) list.push(row);
    else children.set(parent, [row]);
  }

  const part = (row: AssemblyBomRow): TreeInputPart => ({
    id: row.id,
    catalogNumber: String(row.catalogNumber ?? ""),
    name: String(row.name ?? ""),
    quantity: Number(row.quantity) || 1,
    purchased: isPurchasedRow(row),
    imageSrc: row.avatar || "",
  });

  // `path`: the assemblies above (stops one that contains itself).
  const contents = (parentId: string | null, path: string[]) => {
    const items = children.get(parentId) ?? [];
    return {
      parts: items.filter((r) => !r.isAssembly).map(part),
      subs: items.filter((r) => r.isAssembly).map((r) => assembly(r, path)),
    };
  };

  const assembly = (row: AssemblyBomRow, path: string[]): TreeInput => {
    // Marked standard (bought whole): its insides aren't loaded or shown.
    const open = !row.markedStandard && !path.includes(row.id);
    const inside = open ? contents(row.id, [...path, row.id]) : { parts: [], subs: [] };
    return {
      id: row.id,
      catalogNumber: String(row.catalogNumber ?? ""),
      name: String(row.name ?? ""),
      quantity: Number(row.quantity) || 1,
      bought: !!row.markedStandard,
      missing: false,
      imageSrc: row.avatar || "",
      ...inside,
    };
  };

  return {
    id: "root",
    catalogNumber: root.catalogNumber,
    name: root.name,
    quantity: 1,
    bought: false,
    missing: false,
    imageSrc: root.imageSrc,
    ...contents(null, []),
  };
}
