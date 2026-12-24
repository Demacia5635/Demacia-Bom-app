import mongoose from "mongoose";
import { PART_TYPES } from "../../shared/util/parts/partType";

const onshapeIDSchema = new mongoose.Schema(
  {
    documentID: { type: String, required: true },
    wvmType: { type: String, enum: ["w", "v", "m"], required: true },
    wvmID: { type: String, required: true },
    elementID: { type: String, required: true },
    partID: { type: String, required: true },
    // The Onshape configuration this record is (Standard Content sizes, e.g.
    // M5 vs M10 of one library part), as the panel normalises it: decoded,
    // parameters sorted, "" or absent for the default. Records saved before
    // it existed have none (controllers/parts/partResolve.ts).
    configuration: { type: String },
  },
  { _id: false },
);

const partSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    // Who saved it last (X-Updated-By): a convenience, not an audit trail.
    updatedBy: { type: String },

    name: { type: String },
    catalogNumber: { type: String },
    // The part's identity (catalogNumbers.ts): its normalized catalog number,
    // set by the server on every save of a made part with one; unset on bought
    // parts and parts without one. Unique once the old duplicates are merged:
    // scripts/mergeCatalogDuplicates.ts builds that index (not autoIndex, so a
    // duplicate can't fail the server's start).
    catalogKey: { type: String },
    // Set only by the server (controllers/parts/partRevision.ts); none on standard parts.
    revision: { type: Number },
    // When the revision was last set or raised (controllers/parts/partRevision.ts);
    // cleared with it. Older parts get one from the dates backfill.
    revisionAt: { type: Date },
    description: { type: String },
    engineer: { type: String },

    material: { type: String },
    mass: { type: Number },
    // Bounding box in Onshape, longest side first, e.g. "25 × 8 × 8 mm"
    // (set by Publish BOM in the extension; see src/util/partSize.ts).
    size: { type: String },
    price: { type: Number },
    productionType: { type: Number },

    onshapeURL: { type: String },
    avatarID: { type: String },

    stlLink: { type: String },
    // "mm" when the STL was exported in millimetres; absent = made before the
    // fix (metres), so the panel exports it again (controllers/parts/stlUnitsSave.ts).
    stlUnits: { type: String, enum: ["mm"] },
    parasolidLink: { type: String },
    links: { type: String },

    comments: { type: String },
    onshapeID: { type: onshapeIDSchema, required: false },
    vendor: { type: String },
    // Onshape Standard Content (screws, nuts, washers...): bought, not made.
    isStandardContent: { type: Boolean, default: false },
    // The older hand tick ("standard", e.g. a bearing or motor modelled in a
    // team document), saved with isStandardContent true too. Still stored,
    // replaced by partType (#44); read as Purchased when partType is missing.
    markedStandard: { type: Boolean, default: false },
    // Regular / Standard / Purchased (shared/util/parts/partType.ts), set on
    // every save (controllers/parts/partTypeSave.ts); absent on records not
    // saved since (partTypeOf derives it). A bought sub-assembly is also saved
    // as a part (same id as its assembly record) so it lists as one bought item.
    partType: { type: String, enum: PART_TYPES },

    // Which files Publish BOM keeps for this part (set in the BOM extension).
    // Absent on parts saved before these choices existed.
    wantStl: { type: Boolean },
    wantParasolid: { type: Boolean },
    // Model version (Part Studio change marker + configuration) the saved
    // thumbnail/STL/Parasolid were made from; unchanged -> not re-exported.
    filesModelVersion: { type: String },
    // Hash of the part's mass properties (volume, centroid, inertia) from the
    // extension: changes only when this part's geometry does, not on renames.
    // Bumps the revision (controllers/parts/partRevision.ts). Absent on older saves.
    geometryHash: { type: String },

    driveFileId: { type: String },
    imageUrl: { type: String },
  },
  {timestamps: true },
);

// The Onshape key is an attribute (the record keeps its id when Onshape gives
// the part a new ID): POST /resolve finds a part by its current key too.
partSchema.index({ "onshapeID.documentID": 1, "onshapeID.elementID": 1, "onshapeID.partID": 1 });

/** The unique index on catalogKey (made parts with a number), built by scripts/mergeCatalogDuplicates.ts. */
export const CATALOG_KEY_INDEX = {
    name: "catalogKey_unique",
    key: { catalogKey: 1 },
    options: { name: "catalogKey_unique", unique: true, partialFilterExpression: { catalogKey: { $type: "string" } } },
} as const;

const Part = mongoose.model("Part", partSchema);

export default Part;