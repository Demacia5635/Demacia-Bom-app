/**
 * Security review H4 (second half): without a session, a part or BOM save may
 * only point a file field at a file just uploaded (a publish uploads its
 * files, then saves the records pointing at them). Otherwise anyone with the
 * public client secret could point a record at another record's file, or at
 * any ID, and then delete the old file as "unused". Clearing a field stays
 * allowed: the old extension clears STL / Parasolid when they're unticked.
 * Signed-in saves aren't checked. EXTENSION_SIGNIN=required closes the rest.
 */
import { drive } from "./driveClient";
import { FILE_FIELDS } from "./driveFolderPlan";

/** How long after its upload a file counts as fresh. */
export const FRESH_MS = 6 * 60 * 60 * 1000;
const MAX_REMEMBERED = 20_000;
const DRIVE_ID = /^[A-Za-z0-9_-]{10,100}$/;

/** fileId -> when this server uploaded it. */
const uploads = new Map<string, number>();

/** Called after every upload through the server. */
export function rememberUpload(fileId: string, now = Date.now()): void {
    uploads.set(fileId, now);
    if (uploads.size > MAX_REMEMBERED) {
        for (const [id, at] of uploads) {
            if (now - at > FRESH_MS || uploads.size > MAX_REMEMBERED) uploads.delete(id);
            else break;
        }
    }
}

/**
 * Uploaded within FRESH_MS: remembered by this server, or (after a restart)
 * created that recently according to Drive, inside the team folders.
 */
export async function isFreshUpload(fileId: string, now = Date.now()): Promise<boolean> {
    const at = uploads.get(fileId);
    if (at !== undefined) return now - at <= FRESH_MS;
    try {
        const file = await drive.getFile(fileId);
        const created = file.createdTime ? new Date(file.createdTime).getTime() : NaN;
        if (!Number.isFinite(created) || now - created > FRESH_MS) return false;
        return await drive.isInTeamFolders(fileId);
    } catch {
        return false;
    }
}

/**
 * For a save without a session: the first file field it would point at an
 * existing file that isn't a fresh upload, or null when every change is
 * allowed (unchanged, cleared, or a fresh upload).
 */
export async function unsignedFileChangeProblem(before: Record<string, any> | null, fields: Record<string, any>): Promise<{ field: string; message: string } | null> {
    for (const field of FILE_FIELDS) {
        if (!(field in fields)) continue;
        const value = typeof fields[field] === "string" ? fields[field].trim() : fields[field];
        if (value === "" || value === null || value === undefined) continue;
        const old = typeof before?.[field] === "string" ? before[field].trim() : before?.[field];
        if (value === old) continue;
        if (typeof value !== "string" || !DRIVE_ID.test(value) || !(await isFreshUpload(value))) {
            return {
                field,
                message: `${field} can only be set to a file uploaded in the last few hours, unless you're signed in`,
            };
        }
    }
    return null;
}
