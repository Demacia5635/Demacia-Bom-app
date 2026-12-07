import mongoose from "mongoose";

/**
 * The member picked on the team's shared account in the extension, per Google
 * sign-in (services/auth/sharedPicks.ts). The extension's frozen shell keeps
 * the token it got from the sign-in and can't take a new one from the panel,
 * so POST /auth/refresh with any token of that sign-in reads the pick here.
 * Removed by MongoDB when the sign-in's 12 hours end (TTL on expireAt).
 */
const sharedPickSchema = new mongoose.Schema(
    {
        /** The sign-in's sid: one pick per Google sign-in; a switch replaces it. */
        _id: { type: String, required: true },
        /** The shared account's Google subject and the sign-in time, as in its tokens. */
        sub: { type: String, required: true },
        authAt: { type: Number, required: true },
        email: { type: String, required: true },
        name: { type: String, required: true },
        at: { type: Date, required: true },
        expireAt: { type: Date, required: true },
    },
    { versionKey: false },
);
sharedPickSchema.index({ expireAt: 1 }, { expireAfterSeconds: 0 });

const SharedPick = mongoose.model("SharedPick", sharedPickSchema, "sharedPicks");

export default SharedPick;
