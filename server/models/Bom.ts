import mongoose from "mongoose";
import { PART_TYPES } from "../../shared/util/parts/partType";

const onshapeIDSchema = new mongoose.Schema(
  {
    documentID: { type: String, required: true },
    wvmType: { type: String, required: true },
    wvmID: { type: String, required: true },
    elementID: { type: String, required: true },
    bomID: { type: String, required: false },
  },
  {
    _id: false,
  },
);

const subPartSchema = new mongoose.Schema(
  {
    partID: { type: String, required: true },
    quantity: { type: Number, required: true, default: 1 },
  },
  { _id: false },
);

const subAseemblySchema = new mongoose.Schema(
  {
    bomID: { type: String, required: true },
    quantity: { type: Number, required: true, default: 1 },
  },
  { _id: false },
);

const bomSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    // Who saved it last (X-Updated-By): a convenience, not an audit trail.
    updatedBy: { type: String },

    name: { type: String },
    catalogNumber: { type: String },
    projectCatalogNumber: { type: String },
    description: { type: String },
    engineer: { type: String },

    parts: { type: [subPartSchema], default: [] },
    subAssemblies: { type: [subAseemblySchema], default: [] },

    onshapeURL: { type: String },
    avatarID: { type: String },

    // Added fields to support Google Drive caching:
    driveFileId: { type: String, default: "" },
    // Model version (fingerprint of the tree's change markers) the saved
    // thumbnail was rendered from; unchanged -> not rendered again on publish.
    filesModelVersion: { type: String },
    imageUrl: { type: String, default: "" },

    comments: { type: String },
    onshapeID: { type: onshapeIDSchema, required: false },
    vendor: { type: String },
    // Marked as a standard (bought) part in the BOM extension, e.g. a motor:
    // its insides aren't loaded or published, and parent assemblies list it
    // under `parts` (a part record with the same id) instead of `subAssemblies`.
    markedStandard: { type: Boolean, default: false },
    // Regular / Standard / Purchased (#44, shared/util/parts/partType.ts),
    // replacing markedStandard (still stored; read as Purchased when partType
    // is missing). Standard or Purchased: bought whole, as described above.
    // Absent on records not saved since (partTypeOf derives it).
    partType: { type: String, enum: PART_TYPES },
    // When the extension's publish last saved it. Set only by the server, on a
    // save from the extension's Origin whose body says `published: true`
    // (bomController.ts); a website edit or other save leaves it. Absent on
    // BOMs not published since it was added (no backfill).
    publishedAt: { type: Date },
  },
  // No _id: false here: a top-level document needs its _id for .save()/create().
  { timestamps: true },
);

// GET /usedIn/:id finds the BOMs that list a given sub-assembly.
bomSchema.index({ "subAssemblies.bomID": 1 });
// Saving checks that no other BOM has the same catalog number.
bomSchema.index({ catalogNumber: 1 });
// Whether a part is used (deleting parts refuses used ones).
bomSchema.index({ "parts.partID": 1 });
// Saving checks for the same Onshape assembly saved from another workspace/version.
bomSchema.index({ "onshapeID.documentID": 1, "onshapeID.elementID": 1 });

const Bom = mongoose.model("Bom", bomSchema);

export default Bom;