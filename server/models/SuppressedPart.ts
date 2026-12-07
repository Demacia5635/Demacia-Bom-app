import mongoose from "mongoose";

/**
 * Part Studio parts the team marked as helpers (extension 6.1.1's "suppress"),
 * so the panel shows no errors for them. Shared team-wide: one document per
 * suppressed part, removed when it's unsuppressed (GET / POST /db/suppressed).
 */
const suppressedPartSchema = new mongoose.Schema(
    {
        /** `${documentID}_${elementID}_${partID}`: one document per part, so suppressing twice changes nothing. */
        _id: { type: String, required: true },
        documentID: { type: String, required: true },
        elementID: { type: String, required: true },
        partID: { type: String, required: true },
        /** Who suppressed it: the Onshape user name the extension sent, else the signed-in name. */
        by: { type: String, default: "" },
        at: { type: Date, required: true },
        /** "shared account" when suppressed on the team's shared account (by is then the picked name). */
        actedVia: { type: String },
    },
    { versionKey: false },
);
// GET /db/suppressed lists one Part Studio's.
suppressedPartSchema.index({ documentID: 1, elementID: 1 });

const SuppressedPart = mongoose.model("SuppressedPart", suppressedPartSchema, "suppressedParts");

export default SuppressedPart;
