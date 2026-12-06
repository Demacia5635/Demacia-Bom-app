/**
 * The user's rule (2026-12-06): "mass should only be gotten from Onshape and
 * then be readonly everywhere else". A part's mass and size come from the
 * extension's publish (it reads them from Onshape); a save from anywhere else
 * may send them back unchanged, never different.
 *
 * Who may change them:
 * - a signed-in extension session (client "extension");
 * - a save without a session: only the extension's old rights get a part save
 *   that far (access.ts: an extension Origin, or none), so 5.x publishes keep
 *   working while EXTENSION_SIGNIN=optional; with "required" they're refused
 *   before this.
 * Not a website session, signed in or as the admin.
 */
const MEASURES = ["mass", "size"] as const;

/** A value as compared: empty (missing, null, "") as null, a number written as text as that number, text trimmed. */
function normal(field: (typeof MEASURES)[number], value: unknown): unknown {
    if (value === undefined || value === null || (typeof value === "string" && value.trim() === "")) return null;
    if (field === "mass" && typeof value === "string" && Number.isFinite(Number(value))) return Number(value);
    return typeof value === "string" ? value.trim() : value;
}

/** Why this save may not change mass or size (a message and its field), or null. */
export function measureChangeError(
    fields: Record<string, unknown>,
    stored: Record<string, unknown> | null | undefined,
    user: { client?: string } | undefined,
) {
    if (!user || user.client === "extension") return null;
    for (const field of MEASURES) {
        if (!Object.hasOwn(fields, field)) continue;
        if (normal(field, fields[field]) === normal(field, stored?.[field])) continue;
        return { message: "Mass and size come from Onshape: publish from the extension", field };
    }
    return null;
}
