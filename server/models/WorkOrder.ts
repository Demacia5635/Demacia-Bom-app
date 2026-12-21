import mongoose from "mongoose";

const subPartSchema = new mongoose.Schema(
  {
    partID: { type: String, required: true },
    // No defaults: the website takes the quantity from the BOM and no longer
    // stores either field. Kept in the schema for records that have them.
    quantityTotal: { type: Number },
    quantityMade: { type: Number },
    statusCode: { type: mongoose.Schema.Types.Mixed, default: "In Planning" },
    Priority: { type: String, default: "Medium" },
    manufacturingMethod: { type: String, default: "Manual" },
    productionGCOwner: { type: String },
    productionMakingOwner: { type: String },
    comments: { type: String },
    links: { type: String },                 // Added Links schema definition
    approxArrivalDate: { type: String },     // Added Arrival Date schema definition
    updatedBy: { type: String },
    // Set by the server when the work order is created (#/stale): the part's
    // revision then, and its total quantity through the BOM then.
    revisionAtCreation: { type: Number },
    quantityAtCreation: { type: Number },
    updatedAt: { type: Date },
    createdAt: { type: Date },
  },
  { _id: false },
);

// Parts of the work order cut together in one CNC run (same thickness and
// material): they share one G-code link. Kept apart from parts[], so a part's
// own links come back when it leaves a group. Written only by
// POST /id/:id/cncGroup (never by the whole-work-order save).
const cncGroupSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    partIDs: { type: [String], default: [] },
    links: { type: String, default: "" },
    createdAt: { type: Date },
    updatedAt: { type: Date },
  },
  { _id: false },
);

// A deletion (security review M4): a member's Delete hides the work order
// and asks the admin ("pending"); the admin's accept (or the admin's own
// Delete) makes it "deleted", kept until purgeAt for a restore, after which
// MongoDB removes it (the TTL index below). Absent on normal work orders.
const deletionSchema = new mongoose.Schema(
  {
    state: { type: String, enum: ["pending", "deleted"], required: true },
    requestedAt: { type: Date, required: true },
    requestedBy: { type: String, default: "" },
    decidedAt: { type: Date },
    decidedBy: { type: String },
    purgeAt: { type: Date },
  },
  { _id: false },
);

const workOrderSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true, index: true },
    // #50: 1000 up, given only by the server on create (services/records/workOrderSerials.ts);
    // never changes. Absent on older work orders until the admin numbers them.
    serialNumber: { type: Number },
    // Who saved it last (X-Updated-By): a convenience, not an audit trail.
    updatedBy: { type: String },

    name: { type: String },
    bomID: { type: String },
    workOrderOwner: { type: String },
    description: { type: String },

    parts: { type: [subPartSchema], default: [] },
    cncGroups: { type: [cncGroupSchema], default: [] },

    avatarID: { type: String },

    comments: { type: String },

    deletion: { type: deletionSchema, default: undefined },
  },
  // No _id: false here: a top-level document needs its _id for .save()/create().
  { timestamps: true },
);

// GET /all lists work orders oldest first (IDs are UUIDs, so not by id).
workOrderSchema.index({ createdAt: 1, id: 1 });
// Unique serials; older work orders without one aren't indexed (sparse).
workOrderSchema.index({ serialNumber: 1 }, { unique: true, sparse: true });
// An accepted deletion: MongoDB removes the work order at deletion.purgeAt.
workOrderSchema.index({ "deletion.purgeAt": 1 }, { expireAfterSeconds: 0 });
// #/deletes and the pendingDeletes count.
workOrderSchema.index({ "deletion.state": 1 }, { sparse: true });

const WorkOrder = mongoose.model("Work Order", workOrderSchema);

/** Work orders that aren't deleted or waiting for deletion: every list and count uses this. */
export const LIVE_ORDERS = { deletion: { $exists: false } };

export default WorkOrder;