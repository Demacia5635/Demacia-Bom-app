import mongoose from "mongoose";

/**
 * The team's answers to the panel's question about mirrored copies of bought
 * parts and kits: is the mirrored copy the same item as the bought original?
 * Shared team-wide, per top assembly (documentID, elementID, config). One
 * document per answer (GET / POST /db/mirror-answers).
 */
const mirrorAnswerSchema = new mongoose.Schema(
    {
        /** sha256 of the assembly, kind, mirrored and original: answering again replaces it. */
        _id: { type: String, required: true },
        documentID: { type: String, required: true },
        elementID: { type: String, required: true },
        /** "" or "_c" + 8 hex (the configuration's tag). */
        config: { type: String, default: "" },
        kind: { type: String, enum: ["part", "kit"], required: true },
        /** A part's key, or a kit's mirrored part keys, sorted and joined by ",". */
        mirrored: { type: String, required: true },
        /** The bought part's or kit's key. */
        original: { type: String, required: true },
        same: { type: Boolean, required: true },
        /** Who answered: the Onshape user name the extension sent, else the signed-in name. */
        by: { type: String, default: "" },
        at: { type: Date, required: true },
        /** "shared account" when answered on the team's shared account (by is then the picked name). */
        actedVia: { type: String },
    },
    { versionKey: false },
);
// GET /db/mirror-answers lists one assembly's.
mirrorAnswerSchema.index({ documentID: 1, elementID: 1, config: 1 });

const MirrorAnswer = mongoose.model("MirrorAnswer", mirrorAnswerSchema, "mirrorAnswers");

export default MirrorAnswer;
