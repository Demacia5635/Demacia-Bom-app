import mongoose from "mongoose";

/**
 * The audit log (the user approved it): every write to the data, by anyone,
 * with the fields it changed (before -> after), for the website's admin audit
 * page. Capped: MongoDB keeps the last 50,000 entries (at most 50 MB) and
 * drops the oldest by itself. Written by services/records/audit.ts.
 */
const auditSchema = new mongoose.Schema(
    {
        at: { type: Date, default: () => new Date() },
        /** Who: the signed-in name, X-Updated-By, or "" when unknown. */
        who: { type: String },
        /** How: "website" (signed in), "extension", "admin-secret" or "script". */
        via: { type: String },
        requestId: { type: String },
        /** "shared account" when the member picked their name on the team's shared Google account. */
        actedVia: { type: String },
        /** "create", "update", "delete", or an admin action ("repair", "init", "sort"...). */
        action: { type: String, required: true },
        /** "part", "bom", "workOrder", "driveFile" or "system". */
        collection: { type: String, required: true },
        recordId: { type: String },
        recordName: { type: String },
        /** The changed fields: { field, before, after } (long values cut to 300 characters). */
        changes: { type: [mongoose.Schema.Types.Mixed], default: undefined },
    },
    {
        capped: { size: 50 * 1024 * 1024, max: 50_000 },
        versionKey: false,
        // "collection" is a field here, not the model's collection name.
        suppressReservedKeysWarning: true,
    },
);
auditSchema.index({ recordId: 1, _id: -1 });
auditSchema.index({ who: 1, _id: -1 });

const AuditEntry = mongoose.model("AuditEntry", auditSchema, "audit");

export default AuditEntry;
