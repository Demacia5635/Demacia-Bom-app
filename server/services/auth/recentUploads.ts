/**
 * Security review H4 (second half): without a session, a part or BOM save may
 * only point a file field at a file just uploaded (a publish uploads its
 * files, then saves the records pointing at them). Otherwise anyone with the
 * public client secret could point a record at another record's file, or at
 * any ID, and then delete the old file as "unused". Clearing a field stays
 * allowed only for STL / Parasolid: the old extension clears them when
 * they're unticked. And a DELETE of a Drive file without a session may only
 * remove a file a save moved a record off in the last few hours (what a
 * publish does after replacing or unticking a file). Signed-in saves and
 * deletes aren't checked. EXTENSION_SIGNIN=required closes the rest.
 */
import { drive } from "../drive/driveClient";
import { FILE_FIELDS } from "../drive/driveFolderPlan";

/** How long after its upload a file counts as fresh. */
export const FRESH_MS = 6 * 60 * 60 * 1000;
const MAX_REMEMBERED = 20_000;
const DRIVE_ID = /^[A-Za-z0-9_-]{10,100}$/;

/** Fields a save without a session may clear (the old extension's unticked STL / Parasolid). */
export const UNSIGNED_CLEARABLE: readonly string[] = ["stlLink", "parasolidLink"];

/** fileId -> when this server uploaded it. */
const uploads = new Map<string, number>();
/** fileId -> when a save moved a record off it (replaced or cleared). */
const movedOff = new Map<string, number>();

function remember(map: Map<string, number>, fileId: string, now: number): void {
    map.delete(fileId);
    map.set(fileId, now);
    if (map.size > MAX_REMEMBERED) {
        for (const [id, at] of map) {
            if (now - at > FRESH_MS || map.size > MAX_REMEMBERED) map.delete(id);
            else break;
        }
    }
}

/** Called after every upload through the server. */
export function rememberUpload(fileId: string, now = Date.now()): void {
    remember(uploads, fileId, now);
}

const fileValue = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/**
 * Called after every saved part or BOM, signed in or not: the Drive files the
 * save moved the record off (replaced or cleared), which the publish deletes next.
 */
export function rememberMovedOff(before: Record<string, any> | null, fields: Record<string, any>, now = Date.now()): void {
    for (const field of FILE_FIELDS) {
        if (!(field in fields)) continue;
        const old = fileValue(before?.[field]);
        if (DRIVE_ID.test(old) && fileValue(fields[field]) !== old) remember(movedOff, old, now);
    }
}

/** A DELETE without a session: only a file a save moved a record off within FRESH_MS. */
export function wasMovedOffRecently(fileId: string, now = Date.now()): boolean {
    const at = movedOff.get(fileId);
    return at !== undefined && now - at <= FRESH_MS;
}

/** After a delete: the file is gone, so it can't be deleted "again" later. */
export function forgetMovedOff(fileId: string): void {
    movedOff.delete(fileId);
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
 * existing file that isn't a fresh upload, or clear when it isn't STL /
 * Parasolid; null when every change is allowed (unchanged, an STL / Parasolid
 * cleared, or a fresh upload).
 */
export async function unsignedFileChangeProblem(before: Record<string, any> | null, fields: Record<string, any>): Promise<{ field: string; message: string } | null> {
    for (const field of FILE_FIELDS) {
        if (!(field in fields)) continue;
        const value = typeof fields[field] === "string" ? fields[field].trim() : fields[field];
        const old = typeof before?.[field] === "string" ? before[field].trim() : before?.[field];
        const empty = (v: unknown) => v === "" || v === null || v === undefined;
        if (empty(value)) {
            if (empty(old) || UNSIGNED_CLEARABLE.includes(field)) continue;
            return { field, message: `${field} can only be cleared when you're signed in` };
        }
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
