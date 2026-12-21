import mongoose from "mongoose";

/**
 * Named counters (collection `counters`). One so far: "workOrderSerial"
 * (services/records/workOrderSerials.ts), the last work-order serial number
 * given out, and whether the existing work orders have been numbered.
 */
const counterSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    /** The last number given out. */
    seq: { type: Number, required: true },
    /** "migrating" while the admin numbers the existing work orders, "ready" afterwards. */
    state: { type: String, enum: ["migrating", "ready"] },
  },
  { versionKey: false, timestamps: true },
);

const Counter = mongoose.model("Counter", counterSchema, "counters");

export default Counter;
