import mongoose from "mongoose";

/**
 * Writes made with the extension's old rights, without signing in (plan C):
 * one counter per day, browser, route and name. #/server shows the last 7
 * days, so the admin can see when every extension has been updated and
 * EXTENSION_SIGNIN can be set to "required". Each row is dropped 35 days
 * after its last write.
 */
const unsignedWriteSchema = new mongoose.Schema(
    {
        /** UTC day, "YYYY-MM-DD". */
        day: { type: String, required: true },
        /** "Chrome extension", "Firefox extension", "no Origin (Chrome)", ... */
        source: { type: String, required: true },
        /** e.g. "POST /db/part/id". */
        route: { type: String, required: true },
        /** The X-Updated-By name the extension sent ("" if none). */
        who: { type: String, default: "" },
        /** "allowed" (EXTENSION_SIGNIN=optional) or "refused" (required). */
        outcome: { type: String, required: true },
        count: { type: Number, default: 0 },
        lastAt: { type: Date, required: true },
    },
    { versionKey: false },
);
unsignedWriteSchema.index({ day: 1, source: 1, route: 1, who: 1, outcome: 1 }, { unique: true });
unsignedWriteSchema.index({ lastAt: 1 }, { expireAfterSeconds: 35 * 24 * 60 * 60 });

const UnsignedWrite = mongoose.model("UnsignedWrite", unsignedWriteSchema);

export default UnsignedWrite;
