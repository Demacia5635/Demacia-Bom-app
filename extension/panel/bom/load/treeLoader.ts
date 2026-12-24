/**
 * Loading the panel's tree: from the top assembly's Onshape BOM, every
 * sub-assembly and part as a row, with its database record when it has one
 * (Onshape first, the database for what Onshape doesn't have).
 */
import type { BomModel, PartModel } from "../../../../shared/util/misc/models";
import type AssemblyBomRow from "../models/assemblyBomRow";
import { getOnshapeThumbnailSrc, type OnshapeKey } from "../api/bomApi";
import { parseOnshapeBomTable, type OnshapeBomTable, type OptionalBomField, type ParsedOnshapeBomRow } from "./onshapeBom";
import { assemblyKeyId, bomIdOf, buildOnshapeElementURL, configTag, instanceConfiguration, itemKey, keyOf, keyString, partRecordId, recordId } from "../models/onshapeKeys";
import { createCachedSources, createLimiter, directSources, recordLookup, type TreeSources } from "./requestPool";
import {
  catalogNumberInName,
  initialFileChoice,
  fillCatalogNumberFromName,
  stampOf,
  STANDARD_PART_ENGINEER,
  withChangeTracking,
  hasNoRevision,
  revisionLabel,
  type FieldValues,
} from "../rows/rowRules";
import { savedStlUnits } from "../publish/stlUnits";
import { isBoughtRow, isBoughtPick, isPartType, partTypeOfRecord, type PartType } from "../rows/partType";

/** Requests in flight at once during Refresh BOM (Onshape + our server). */
export const REFRESH_CONCURRENCY = 6;

/** Onshape's Part number property. */
const PART_NUMBER_PROPERTY_ID = "57f3fb8efa3416c06701d60f";

/**
 * The top assembly's Part number. Onshape's BOM doesn't carry its own
 * assembly's (its lines do), so it's read from the element's properties when
 * the BOM has none (the user's report, 2026-12-23: a Part number set in
 * Onshape still showed "no catalog number" after Refresh BOM). A failed read
 * leaves the BOM as it is.
 */
export async function withTopPartNumber(
  bom: OnshapeBomTable,
  read: () => Promise<{ properties?: { propertyId?: string; name?: string; value?: unknown }[] }>
): Promise<OnshapeBomTable> {
  if (String(bom.partNumber ?? "").trim()) return bom;
  try {
    const { properties = [] } = await read();
    const prop = properties.find((p) => p.propertyId === PART_NUMBER_PROPERTY_ID) ?? properties.find((p) => p.name?.trim().toLowerCase() === "part number");
    const value = typeof prop?.value === "string" ? prop.value.trim() : "";
    return value ? { ...bom, partNumber: value } : bom;
  } catch {
    return bom;
  }
}

/**
 * The assembly's name from its Onshape BOM name ("BOM of <assembly>", or
 * "BOM : <assembly>", "BOM: …", "BOM - …"), without the label. A top named
 * like a catalog number then gives its number when Onshape's Part number is
 * empty ("BOM : 2603-1000" hid 2603-1000: the user's report, 2026-12-23).
 * "" when there is no name, so callers can fall back with `||`.
 */
export function assemblyNameOf(bom: Pick<OnshapeBomTable, "name"> | null | undefined): string {
  return (bom?.name ?? "").replace(/^\s*BOM(?:\s+of\b|\s*[:\-\u2013\u2014])\s*/i, "").trim();
}

/** What a walk of the assembly tree (expandTree) works with. */
interface ExpandContext {
  /** The Onshape host the panel's tab is on (for rows' Onshape links). */
  server: string | null;
  src: TreeSources;
  /** The top assembly's database record (null when it isn't saved). */
  rootBomDB: BomModel | null;
  /** Sub-assemblies already in the tree (listed once). */
  visited: Set<string>;
  /** Rows found, in Onshape's order. */
  out: AssemblyBomRow[];
  /** Called for each item as the walk reaches it (progress). */
  onItem?: (name: string) => void;
  /**
   * Catalog numbers edited in the panel, by row id (a refresh keeping edits):
   * the part's record is looked up by the number it will be published with.
   */
  lookupNumbers?: ReadonlyMap<string, string>;
}

interface ResolvedNode {
  row: AssemblyBomRow;
  key?: OnshapeKey;
  bomID?: string;
  onshapeBom?: OnshapeBomTable;
}

/** The Part type saved in a record, if one was (records saved before #44 have none). */
function storedPartType(record: unknown): PartType | undefined {
  const value = (record as { partType?: unknown } | null | undefined)?.partType;
  return isPartType(value) ? value : undefined;
}

/**
 * The catalog number a part's record is looked up by (a made part IS its
 * catalog number): Onshape's Part number, else a number at the start of its
 * name. None for bought items (Standard Content, vendor parts): they're found
 * by their Onshape key.
 */
function lookupCatalogNumber(item: ParsedOnshapeBomRow): string | undefined {
  if (item.itemSource.isStandardContent || item.vendor) return undefined;
  const partNumber = String(("partNumber" in item.onshapeFields ? item.onshapeFields.partNumber : item.partNumber) ?? "").trim();
  return partNumber || catalogNumberInName(item.name) || undefined;
}

/**
 * Starts every request the tree walk will need, in parallel: each
 * sub-assembly's Onshape BOM (in its instance's configuration) and database
 * record, and each part's record. A failure is dropped from the cache, so the
 * walk asks again and reports it if it fails again.
 */
export async function prefetchTree(bom: OnshapeBomTable, src: TreeSources, seen = new Set<string>()): Promise<void> {
  await Promise.all(
    parseOnshapeBomTable(bom).map(async (item) => {
      const key = itemKey(item);
      if (!item.isSubassembly) {
        await src.dbPart(key, item.itemSource.partId || "", lookupCatalogNumber(item), item.itemSource.configuration).catch(() => {});
        return;
      }
      const configuration = instanceConfiguration(item);
      const seenKey = keyString(key) + configTag(configuration);
      if (seen.has(seenKey)) return;
      seen.add(seenKey);
      const sub = await src.onshapeBom(key, false, configuration).catch(() => null);
      if (!sub) return;
      // As the walk: a bought sub-assembly's insides are loaded too (shown, not published).
      await src.dbBom(key, bomIdOf(sub, key) + configTag(configuration)).catch(() => null);
      await prefetchTree(sub, src, seen);
    })
  );
}

export async function resolveBomNode(
  /** The Onshape host the panel's tab is on (for the row's Onshape link). */
  server: string | null,
  key: OnshapeKey,
  parentRowId: string | null,
  rootBom: BomModel | null | 'root',
  /** The parent BOM's line for this sub-assembly (its part number etc.); absent for the root. */
  parentItem?: ParsedOnshapeBomRow,
  /** Where Onshape/database data comes from (a per-load prefetching cache, or direct). */
  src: TreeSources = directSources
): Promise<{ node: ResolvedNode; dbBom: BomModel | null }> {
  // The instance's configuration: its items, and its own row and record (configTag).
  const configuration = parentItem ? instanceConfiguration(parentItem) : "";
  const onshapeBom = await src.onshapeBom(key, rootBom === 'root', configuration);
  const bomID = bomIdOf(onshapeBom, key) + configTag(configuration);

  const { record: dbBom, problem: lookupProblem } = await recordLookup(src.dbBom(key, bomID));
  const rowId = recordId(key, bomID);

  const isPublished = Boolean(dbBom);
  const onshapeUrl = buildOnshapeElementURL(server, key);
  // Onshape where its BOM has the value, the database for the rest.
  const fromOnshape = parentItem?.onshapeFields ?? {};
  const pick = (field: OptionalBomField, dbValue: string | undefined, fallback = "") =>
    field in fromOnshape ? String(fromOnshape[field] ?? "") : dbValue || fallback;
  const vendor = dbBom?.vendor || onshapeBom.bomSource?.element?.vendor || "";
  // Part type (#44): a bought (Standard or Purchased) sub-assembly is one item;
  // its insides are shown under it but not checked or published
  // (withoutBoughtInsides). The top assembly is always Regular. The record's
  // value when saved (the server's rule, partTypeOfRecord), else Regular.
  const partTypeSaved = rootBom !== "root" ? storedPartType(dbBom) : undefined;
  const partType: PartType = rootBom === "root" ? "regular" : partTypeOfRecord(dbBom);
  const bought = isBoughtPick(partType);

  const row: AssemblyBomRow = {
    id: rowId,
    parentId: parentRowId,
    isExpanded: true,
    ...(lookupProblem ? { lookupProblem } : {}),
    source: isPublished ? "db" : "onshape-only",
    isAssembly: true,
    // Always Onshape's current thumbnail; the saved one is replaced on Publish BOM.
    avatar: getOnshapeThumbnailSrc(key),
    name: parentItem?.name || assemblyNameOf(onshapeBom) || dbBom?.name || key.elementID,
    onshape: parentItem?.name || assemblyNameOf(onshapeBom) ? { name: parentItem?.name || assemblyNameOf(onshapeBom) } : {},
    catalogNumber: pick("partNumber", dbBom?.catalogNumber, onshapeBom.partNumber || ""),
    revision: "-",
    description: onshapeBom.description || pick("description", dbBom?.description),
    // The database's, never Onshape's Engineer property (the user's rule, 2026-12-04).
    engineer: bought ? STANDARD_PART_ENGINEER : dbBom?.engineer || "",
    material: "-",
    mass: 0,
    price: 0,
    quantity: parentItem?.quantity || 1,
    comments: pick("comments", dbBom?.comments),
    saved: { avatarID: dbBom?.avatarID || undefined, filesModelVersion: dbBom?.filesModelVersion || undefined },
    dbUpdatedAt: stampOf(dbBom?.updatedAt),
    documentID: key.documentID,
    wvmType: key.wvmType,
    wvmID: key.wvmID,
    elementID: key.elementID,
    entityID: bomID,
    onshapeURL: dbBom?.onshapeURL || onshapeUrl,
    exportSTL: "",
    exportParasolid: "",
    vendor,
    ...(configuration ? { configuration } : {}),
    partType,
    ...(partTypeSaved ? { partTypeSaved } : {}),
  };

  const tracked = withChangeTracking(
    row,
    dbBom
      ? ({
          name: dbBom.name ?? "",
          description: dbBom.description ?? "",
          catalogNumber: dbBom.catalogNumber ?? "",
          engineer: dbBom.engineer ?? "",
          comments: dbBom.comments ?? "",
          partType,
        } as unknown as FieldValues)
      : null
  );
  // A sub-assembly named like a catalog number gets it as its number (the top
  // assembly has no row: the Publish form fills it the same way).
  const filled = rootBom === "root" ? tracked : fillCatalogNumberFromName(tracked);
  return { node: { row: filled, key, bomID, onshapeBom }, dbBom };
}

export async function resolvePartRow(
  /** The Onshape host the panel's tab is on (for the row's Onshape link). */
  server: string | null,
  parsedItem: ParsedOnshapeBomRow,
  parentRowId: string | null,
  /** Where Onshape/database data comes from (a per-load prefetching cache, or direct). */
  src: TreeSources = directSources,
  /** Catalog numbers edited in the panel, by row id (ExpandContext.lookupNumbers). */
  lookupNumbers?: ReadonlyMap<string, string>
): Promise<AssemblyBomRow> {
  const key = itemKey(parsedItem);
  const partID = parsedItem.itemSource.partId || "";
  // Each size of a configured part is its own item and record (partRecordId).
  const configuration = parsedItem.itemSource.configuration || "";
  const rowId = partRecordId(key, partID, configuration);

  const number = lookupNumbers?.get(rowId) ?? lookupCatalogNumber(parsedItem);
  const { record: dbPart, problem: lookupProblem } = await recordLookup<PartModel>(src.dbPart(key, partID, number, configuration));
  // Found by catalog number under another Onshape key: Publish saves to that record.
  const savedUnder = dbPart?.onshapeID?.partID
    ? partRecordId(dbPart.onshapeID, dbPart.onshapeID.partID, (dbPart.onshapeID as { configuration?: string }).configuration)
    : undefined;
  const linked = dbPart?.id && dbPart.id !== rowId ? { recordId: dbPart.id } : {};

  const isPublished = Boolean(dbPart);
  const onshapeUrl = buildOnshapeElementURL(server, key);
  // Onshape where its BOM has the value, the database for the rest.
  const fromOnshape = parsedItem.onshapeFields;
  const pickText = (field: OptionalBomField, dbValue: string | undefined) =>
    field in fromOnshape ? String(fromOnshape[field] ?? "") : dbValue || "";
  const pickNumber = (field: OptionalBomField, dbValue: number | undefined) =>
    field in fromOnshape ? Number(fromOnshape[field]) || 0 : dbValue || 0;

  // Part type (#44): Standard Content (screws, nuts...) is always Standard;
  // else the record's (the server's rule, partTypeOfRecord), else Regular.
  // Bought (Standard or Purchased): no engineer, files or Onshape link. A
  // vendor makes it Purchased after the load (markVendorPurchased).
  const vendor = dbPart?.vendor || parsedItem.vendor || "";
  const isStandardContent = !!parsedItem.itemSource.isStandardContent;
  const partTypeSaved = storedPartType(dbPart);
  const partType: PartType = isStandardContent ? "standard" : partTypeOfRecord(dbPart);
  const standard = isBoughtPick(partType);

  // Which files Publish BOM keeps (initialFileChoice).
  const material = pickText("material", dbPart?.material);
  const files = initialFileChoice(dbPart, material, standard);

  const savedValues: FieldValues | null = dbPart
    ? ({
        name: dbPart.name ?? "",
        description: dbPart.description ?? "",
        catalogNumber: dbPart.catalogNumber ?? "",
        engineer: dbPart.engineer ?? "",
        material: dbPart.material ?? "",
        price: dbPart.price ?? 0,
        comments: dbPart.comments ?? "",
        wantStl: files.wantStl,
        wantParasolid: files.wantParasolid,
        partType,
      } as unknown as FieldValues)
    : null;

  return fillCatalogNumberFromName(withChangeTracking({
    id: rowId,
    ...linked,
    ...(savedUnder ? { recordKey: savedUnder } : {}),
    parentId: parentRowId,
    isExpanded: false,
    ...(lookupProblem ? { lookupProblem } : {}),
    source: isPublished ? "db" : "onshape-only",
    isAssembly: false,
    // Always Onshape's current image; the saved one is replaced on Publish BOM.
    avatar: getOnshapeThumbnailSrc(key, partID, parsedItem.itemSource),
    name: parsedItem.name || dbPart?.name || partID,
    // Onshape's own name and material (the material only when its BOM has the column).
    onshape: {
      ...(parsedItem.name ? { name: parsedItem.name } : {}),
      ...("material" in parsedItem.onshapeFields ? { material: String(parsedItem.onshapeFields.material ?? "") } : {}),
    },
    catalogNumber: pickText("partNumber", dbPart?.catalogNumber),
    // Set by the server on each save that changes the part (not Onshape's Revision property).
    revision: revisionLabel(dbPart, hasNoRevision({ partType, isStandardContent })),
    description: pickText("description", dbPart?.description),
    // The database's, never Onshape's Engineer property (the user's rule, 2026-12-04).
    engineer: standard ? STANDARD_PART_ENGINEER : dbPart?.engineer || "",
    material,
    mass: pickNumber("mass", dbPart?.mass),
    // The saved size (checked against the current model after the load).
    ...(dbPart?.size ? { size: dbPart.size, sizeVersion: dbPart.filesModelVersion ?? "" } : {}),
    price: pickNumber("price", dbPart?.price),
    quantity: parsedItem.quantity || 1,
    comments: pickText("comments", dbPart?.comments),
    saved: {
      avatarID: dbPart?.avatarID || undefined,
      stlLink: dbPart?.stlLink || undefined,
      stlUnits: savedStlUnits(dbPart),
      parasolidLink: dbPart?.parasolidLink || undefined,
      filesModelVersion: dbPart?.filesModelVersion || undefined,
      geometryHash: dbPart?.geometryHash || undefined,
    },
    dbUpdatedAt: stampOf(dbPart?.updatedAt),
    wantStl: files.wantStl,
    wantParasolid: files.wantParasolid,
    documentID: key.documentID,
    wvmType: key.wvmType,
    wvmID: key.wvmID,
    elementID: key.elementID,
    entityID: partID,
    onshapeURL: standard ? "" : dbPart?.onshapeURL || onshapeUrl,
    exportSTL: standard ? "" : dbPart?.stlLink || "",
    exportParasolid: standard ? "" : dbPart?.parasolidLink || "",
    vendor,
    configuration: parsedItem.itemSource.configuration || "",
    isStandardContent,
    partType,
    ...(partTypeSaved ? { partTypeSaved } : {}),
  }, savedValues));
}

/**
 * Adds the rows under `node` (its parts and sub-assemblies, all the way down)
 * to `ctx.out`, in Onshape's order. A sub-assembly used in several places
 * gets a row under each parent (so each parent's saved BOM lists it), but its
 * contents are listed once: rows share the sub-assembly's id, and the table
 * shows those contents under every row with that id. `ancestors` (the
 * sub-assemblies above `node`) stops an assembly that contains itself. One
 * marked as a standard part is one bought item: its insides are listed too,
 * for the table, and left out of checks and publishing (withoutBoughtInsides).
 * Each configuration of a sub-assembly is its own item (configTag).
 */
export async function expandTree(node: ResolvedNode, isRoot: boolean, ctx: ExpandContext, ancestors: ReadonlySet<string>): Promise<void> {
  const parsedItems = node.onshapeBom ? parseOnshapeBomTable(node.onshapeBom) : [];
  const childParentId = isRoot ? null : node.row.id;

  for (const item of parsedItems) {
    ctx.onItem?.(item.name);
    if (item.isSubassembly) {
      const subKey = itemKey(item);
      const subKeyId = assemblyKeyId(subKey) + configTag(instanceConfiguration(item));
      if (ancestors.has(subKeyId)) continue; // contains itself

      // Another use of an already-loaded sub-assembly is served from the per-load cache.
      const { node: subNode } = await resolveBomNode(ctx.server, subKey, childParentId, ctx.rootBomDB, item, ctx.src);
      ctx.out.push(subNode.row);
      if (ctx.visited.has(subKeyId)) continue; // its contents are already listed
      ctx.visited.add(subKeyId);
      await expandTree(subNode, false, ctx, new Set([...ancestors, subKeyId]));
    } else {
      ctx.out.push(await resolvePartRow(ctx.server, item, childParentId, ctx.src, ctx.lookupNumbers));
    }
  }
}

/**
 * Loads the insides of one sub-assembly row (after its standard-part mark is
 * removed, in a tree saved before bought sub-assemblies' insides were
 * loaded). Rows already in the tree aren't added again.
 */
export async function loadSubtree(
  row: AssemblyBomRow,
  existing: AssemblyBomRow[],
  opts: {
    server: string | null;
    /** The panel's top assembly (part of the cycle guard). */
    rootKey: OnshapeKey | null;
    rootBomDB: BomModel | null;
    /** True once the panel closed: requests not started yet are refused. */
    isCancelled: () => boolean;
  }
): Promise<AssemblyBomRow[]> {
  // Closing the panel stops the requests not started yet (LOAD_CANCELLED).
  const limit = createLimiter(REFRESH_CONCURRENCY, opts.isCancelled);
  const src = createCachedSources(limit);
  const key = keyOf(row);
  const onshapeBom = await src.onshapeBom(key, false, row.configuration ?? "");
  const idOf = (r: AssemblyBomRow) => assemblyKeyId(r) + configTag(r.configuration);
  // Sub-assemblies whose contents the tree already lists (not marked standard, or with rows under them).
  const parents = new Set(existing.map((r) => r.parentId));
  const visited = new Set(existing.filter((r) => r.isAssembly && (!isBoughtRow(r) || parents.has(r.id))).map(idOf));
  visited.add(idOf(row));
  // This row and the assemblies above it (by parentId), for the cycle guard.
  const byId = new Map(existing.map((r) => [r.id, r]));
  const ancestors = new Set<string>();
  for (let r: AssemblyBomRow | undefined = row; r && !ancestors.has(idOf(r)); r = r.parentId ? byId.get(r.parentId) : undefined) {
    ancestors.add(idOf(r));
  }
  ancestors.add(assemblyKeyId(opts.rootKey ?? key));
  const out: AssemblyBomRow[] = [];
  await expandTree(
    { row, key, bomID: row.entityID, onshapeBom },
    false,
    { server: opts.server, src, rootBomDB: opts.rootBomDB, visited, out },
    ancestors
  );
  return out;
}
