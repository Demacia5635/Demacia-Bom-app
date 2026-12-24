/**
 * Loading a Part Studio for its cards (the user's feature #2, 2026-12-06):
 * every part Onshape lists, in Onshape's order, as the same row the BOM table
 * uses (resolvePartRow), so the cards and the table share every rule (saved
 * record lookup by catalog number, change marks, file ticks, problems).
 *
 * Mass and size come only from Onshape (the user's rule, 2026-12-06): mass
 * from the Part Studio's mass properties, size from each part's bounding box.
 * Nothing typed by a user ever replaces them.
 */
import type { PartModel } from "../../../shared/util/misc/models";
import type { OnshapeKey } from "../bom/api/bomApi";
import type { OnshapeBomItem, ParsedOnshapeBomRow } from "../bom/load/onshapeBom";
import { computeModelVersions, partFilesVersion, type ModelVersions } from "../bom/load/modelVersions";
import { documentMicroversionReader, readGeometryHash } from "../bom/load/geometryHash";
import { needsSize, readPartSize, SIZE_CONCURRENCY } from "../bom/load/partSize";
import { createCachedSources, createLimiter, type TreeSources } from "../bom/load/requestPool";
import { REFRESH_CONCURRENCY, resolvePartRow } from "../bom/load/treeLoader";
import type AssemblyBomRow from "../bom/models/assemblyBomRow";
import { partRecordId } from "../bom/models/onshapeKeys";
import { isStandardRow } from "../bom/rows/rowRules";
import { markVendorPurchased } from "../bom/rows/vendorPurchased";
import { getPartMassesKg, getPartStudioParts, type PartStudioPart } from "../onshape/onshapeDirect";

/** Onshape property IDs of the price and comments custom properties (as onshapeBom.ts). */
const PRICE_PROPERTY_ID = "6617a03ef812b159a51a8786";
const COMMENTS_PROPERTY_ID = "66154a7f56997c7041994212";

/** What the saved record says about values that aren't edits (for the card's change list). */
export interface SavedExtras {
  /** kg, as saved. */
  mass?: number;
  size?: string;
}

export interface PartStudioLoad {
  rows: AssemblyBomRow[];
  /** By row ID: the saved mass and size (undefined when the part isn't saved). */
  saved: Map<string, SavedExtras>;
}

const materialName = (m: PartStudioPart["material"]): string =>
  !m ? "" : typeof m === "string" ? m : m.displayName || m.id || "";

/**
 * One Part Studio part as a BOM line (what resolvePartRow reads). The values
 * Onshape has for it are "columns", so they win over the database's, as in a
 * BOM with those columns; material, price and comments only when the part has them.
 */
export function partToBomItem(part: PartStudioPart, key: OnshapeKey, configuration: string, index: number, massKg: number | undefined): ParsedOnshapeBomRow {
  const custom = part.customProperties ?? {};
  const onshapeFields: ParsedOnshapeBomRow["onshapeFields"] = {
    partNumber: String(part.partNumber ?? ""),
    description: String(part.description ?? ""),
  };
  // Onshape's material only when it has one: an empty one never replaces the
  // saved material (it showed as an edit, and Publish would have cleared it).
  const material = materialName(part.material);
  if (material) onshapeFields.material = material;
  if (PRICE_PROPERTY_ID in custom) onshapeFields.price = Number(custom[PRICE_PROPERTY_ID]) || 0;
  if (COMMENTS_PROPERTY_ID in custom) onshapeFields.comments = String(custom[COMMENTS_PROPERTY_ID] ?? "");
  if (massKg !== undefined) onshapeFields.mass = massKg;
  const item: Pick<OnshapeBomItem, "itemSource"> = {
    itemSource: {
      documentId: key.documentID,
      wvmType: key.wvmType,
      wvmId: key.wvmID,
      elementId: key.elementID,
      partId: part.partId,
      configuration,
      isStandardContent: false,
    },
  };
  return {
    onshapeFields,
    itemSource: item.itemSource,
    itemNumber: String(index + 1),
    isSubassembly: false,
    name: part.name ?? "",
    description: String(part.description ?? ""),
    partNumber: String(part.partNumber ?? ""),
    quantity: 1,
    material: materialName(part.material),
    vendor: typeof part.vendor === "string" ? part.vendor : "",
  };
}

/**
 * The Part Studio's parts as rows, each with its saved record. `isCancelled`
 * stops requests not started yet (the panel moved to another tab).
 */
export async function loadPartStudio(
  server: string | null,
  key: OnshapeKey,
  configuration: string,
  isCancelled?: () => boolean
): Promise<PartStudioLoad> {
  const limit = createLimiter(REFRESH_CONCURRENCY, isCancelled);
  const parts = (await getPartStudioParts(key, configuration || undefined)).filter((p) => p?.partId);
  // Mass for every part in one request; a failed read leaves it unknown (never a database value).
  const masses = parts.length
    ? await getPartMassesKg(key, parts.map((p) => p.partId), configuration || undefined).catch(() => null)
    : new Map<string, number>();

  const src = createCachedSources(limit);
  const records = new Map<string, PartModel>();
  const capturing: TreeSources = {
    ...src,
    dbPart: (k, partID, catalogNumber, configuration) =>
      src.dbPart(k, partID, catalogNumber, configuration).then((record) => {
        records.set(partRecordId(k, partID, configuration), record);
        return record;
      }),
  };
  const resolved = await Promise.all(
    parts.map(async (part, i) => {
      const mass = masses?.get(part.partId);
      const row = await resolvePartRow(server, partToBomItem(part, key, configuration, i, mass), null, capturing);
      // Not read from Onshape just now: shown blank and not sent on Publish.
      return mass === undefined ? { ...row, mass: 0, massUnknown: true } : row;
    })
  );
  // A part with a vendor is Purchased, as in the BOM table (the user's rule, 2026-12-22).
  const rows = markVendorPurchased(resolved);
  const saved = new Map<string, SavedExtras>();
  for (const row of rows) {
    const record = records.get(row.id);
    if (record) saved.set(row.id, { mass: typeof record.mass === "number" ? record.mass : undefined, size: record.size || undefined });
  }
  return { rows, saved };
}

/** What's read after the cards show: sizes, the model versions, and which saved shapes changed. */
export interface PartDetails {
  /** Size by row ID, read from Onshape now ("" when it couldn't be). */
  sizes: Map<string, string>;
  versions: ModelVersions;
  /** Row IDs whose shape differs from the saved one (the revision goes up on Publish). */
  shapeChanged: Set<string>;
  /** Row IDs whose Part Studio changed since their files were saved (files exported again). */
  modelChanged: Set<string>;
}

/**
 * Reads each made part's size and, for saved parts whose Part Studio changed
 * since they were published, whether their own shape changed. `onSize` is
 * called as each size arrives.
 */
export async function readPartDetails(
  rows: AssemblyBomRow[],
  onSize: (rowId: string, size: string) => void,
  isCancelled?: () => boolean
): Promise<PartDetails> {
  const sizeLimit = createLimiter(SIZE_CONCURRENCY, isCancelled);
  const sizes = new Map<string, string>();
  const sizeReads = rows
    .filter((r) => needsSize(r) && !isStandardRow(r))
    .map((r) =>
      sizeLimit(() => readPartSize(r, isCancelled)).then(
        (size) => {
          sizes.set(r.id, size);
          onSize(r.id, size);
        },
        () => sizes.set(r.id, "")
      )
    );
  const versions = await computeModelVersions(rows, createLimiter(REFRESH_CONCURRENCY, isCancelled)).catch(
    (): ModelVersions => ({ byRow: new Map(), tree: null })
  );
  const modelChanged = new Set<string>();
  const shapeChanged = new Set<string>();
  const at = documentMicroversionReader();
  const shapeLimit = createLimiter(SIZE_CONCURRENCY, isCancelled);
  await Promise.all([
    ...sizeReads,
    ...rows.map(async (r) => {
      if (r.source !== "db" || isStandardRow(r)) return;
      const version = partFilesVersion(r, versions);
      if (!version || r.saved?.filesModelVersion === version) return;
      modelChanged.add(r.id);
      const savedHash = r.saved?.geometryHash;
      if (!savedHash) return;
      const now = await shapeLimit(() => readGeometryHash(r, at)).catch(() => "");
      if (now && now !== savedHash) shapeChanged.add(r.id);
    }),
  ]);
  return { sizes, versions, shapeChanged, modelChanged };
}
