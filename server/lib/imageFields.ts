/**
 * Security review L9: a record's image fields may hold only a Drive file ID,
 * an inline data: image or nothing (shared/util/parts/imageSources.ts), never
 * a URL every viewer would fetch. Checked on part, BOM and work-order writes.
 */
import { isAllowedImageValue } from "../../shared/util/parts/imageSources";

const IMAGE_FIELDS = ["avatarID", "driveFileId", "imageUrl"] as const;

/**
 * Why these fields can't be saved (a message and its field), or null. A value
 * equal to the stored one always passes, as in the work-order line checks.
 */
export function imageFieldError(fields: Record<string, unknown>, stored: Record<string, unknown> | null | undefined) {
    for (const field of IMAGE_FIELDS) {
        if (!Object.hasOwn(fields, field)) continue;
        const value = fields[field];
        if (stored && stored[field] === value) continue;
        if (!isAllowedImageValue(value))
            return { message: `${field} must be a Drive file ID, a data:image (png, jpeg, gif or webp) or empty`, field };
    }
    return null;
}
