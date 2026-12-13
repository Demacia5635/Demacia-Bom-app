/**
 * The panel's Tree mode: the assembly tree diagram (shared/tree) from
 * the rows the panel loaded from Onshape (with any edits not published yet),
 * not from the database, so it works before publishing.
 *
 * The rows are flat: items of the top assembly have no parent; a sub-assembly
 * used in several places has a row under each parent, all with its id, and
 * its contents are listed once under that id (treeLoader.expandTree).
 */
import type { TreeInput, TreeInputPart } from "../../../../shared/tree/assemblyTreeLayout";
import type AssemblyBomRow from "../models/assemblyBomRow";
import { TOP_ASSEMBLY_ID } from "../problems/workOrderProblems";

interface PanelTreeRoot {
  name: string;
  catalogNumber: string;
  /** The top assembly's image ("" for none). */
  imageSrc: string;
}

/** Bought, not made: Standard Content, marked standard, or a vendor part (the server's rule). */
const isPurchasedRow = (row: AssemblyBomRow) => !!row.isStandardContent || !!row.markedStandard || !!row.vendor?.trim();

/** Problems by row id, then by field (findWorkOrderProblems; the top assembly under TOP_ASSEMBLY_ID). */
type Problems = ReadonlyMap<string, ReadonlyMap<string, string>>;

export function treeInputFromRows(rows: AssemblyBomRow[], root: PanelTreeRoot, problems?: Problems): TreeInput {
  // An item's problems in one text, as the table joins them; none: no field.
  const problemOf = (id: string) => {
    const text = [...(problems?.get(id)?.values() ?? [])].join(" ");
    return text ? { problem: text } : {};
  };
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
    ...problemOf(row.id),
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
    // Marked standard (bought whole): still one bought box, with its insides in it.
    const open = !path.includes(row.id);
    const inside = open ? contents(row.id, [...path, row.id]) : { parts: [], subs: [] };
    return {
      id: row.id,
      catalogNumber: String(row.catalogNumber ?? ""),
      name: String(row.name ?? ""),
      quantity: Number(row.quantity) || 1,
      bought: !!row.markedStandard,
      missing: false,
      imageSrc: row.avatar || "",
      ...problemOf(row.id),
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
    ...problemOf(TOP_ASSEMBLY_ID),
    ...contents(null, []),
  };
}
