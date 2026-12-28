import mongoose from "mongoose";

/**
 * A work order's G-code or picture, or a part's drawing (#40; collection
 * `productionFiles`, services/productionFiles). The file itself is in Drive
 * (G-code and pictures under GOOGLE_DRIVE_CNC_FOLDER_ID, drawings under
 * GOOGLE_DRIVE_DRAWINGS_FOLDER_ID); clients only ever see `_id`.
 *
 * States, set only by the server (the user's rule, 2026-12-21: no automatic
 * old / obsolete):
 * - "current": made for the part as it is;
 * - "pending": the part changed since (geometry or revision, or it left the
 *   work order's BOM; a drawing: no BOM uses the part), waiting for someone
 *   to decide in Publish BOM;
 * - "old" (can still be made, a newer version exists) / "obsolete" (nothing
 *   should be made with it): decided in Publish BOM, or picked when the file
 *   was replaced. These sit in the assembly folder's "archive".
 */
const productionFileSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    /** "preview": a drawing's first page as a PNG, made by the server only (drawingPreviews.ts); never a client's kind. */
    kind: { type: String, enum: ["gcode", "picture", "drawing", "preview"], required: true },
    /** A preview's drawing (_id), set by the server only; the preview follows it (state, folder, trash). */
    previewOf: { type: String },
    partID: { type: String, required: true },
    /** G-code and pictures: the work order; drawings belong to the part. */
    workOrderID: { type: String },
    /** The client's file name, cleaned (fileSniff.ts displayLabel): shown as text only. */
    label: { type: String, default: "" },
    /** Sniffed from the bytes (fileSniff.ts). */
    mimeType: { type: String, required: true },
    ext: { type: String, required: true },
    size: { type: Number, required: true },
    /** Numbers the files of one line (or a part's drawings) for their Drive names. */
    seq: { type: Number, default: 1 },
    /** The part as it was when the file was made (or last decided current): from the stored part, never the request. */
    catalogNumber: { type: String, default: "" },
    revision: { type: Number },
    geometryHash: { type: String },
    /** Whether the part was in the work order's BOM (a drawing: in any BOM) then. */
    inBom: { type: Boolean, default: true },
    state: { type: String, enum: ["current", "pending", "old", "obsolete"], required: true },
    /** Why it's pending: "geometry", "revision", "leftBom" or "partGone". */
    pendingReason: { type: String },
    pendingSince: { type: Date },
    decidedBy: { type: String },
    decidedAt: { type: Date },
    /** The file that replaced it. */
    replacedBy: { type: String },
    /** G-code made by "Process" (#59, services/gcode/processGcode.ts) from this file (_id); set by the server only. */
    processedFrom: { type: String },
    uploadedBy: { type: String },
    actedVia: { type: String },
    /** Drawings: the Onshape drawing tab it was exported from (checked IDs). */
    onshape: {
      type: new mongoose.Schema(
        { documentID: String, wvmType: String, wvmID: String, elementID: String, microversion: String },
        { _id: false },
      ),
      default: undefined,
    },
    // Drive bookkeeping (never sent to clients).
    driveFileId: { type: String, required: true },
    /** The part's assembly folder (current files) and its "archive" (the rest), by stored id. */
    folderId: { type: String, required: true },
    archiveFolderId: { type: String },
    driveName: { type: String },
    /**
     * Obsolete, so moved to Drive's trash (Drive keeps it 30 days; no restore
     * in the app: the user's rule, obsolete means gone). Only because a person
     * chose it: Obsolete for a pending file in Publish BOM, a replace on the
     * same line, or the admin. The record and its audit stay, but it's never
     * listed again and its content can't be downloaded.
     */
    trashedAt: { type: Date },
    trashedBy: { type: String },
    /** Set with trashedAt, cleared once Drive has it in the trash (retried until then). */
    trashPending: { type: Boolean },
  },
  { versionKey: false, timestamps: true },
);

productionFileSchema.index({ workOrderID: 1, partID: 1 });
productionFileSchema.index({ partID: 1, state: 1 });
productionFileSchema.index({ previewOf: 1 }, { sparse: true });

const ProductionFile = mongoose.model("ProductionFile", productionFileSchema, "productionFiles");

export default ProductionFile;
