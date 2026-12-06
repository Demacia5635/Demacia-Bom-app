/**
 * The image values a record may hold in avatarID / driveFileId / imageUrl
 * (security review L9): a Drive file ID (shown through the server's open
 * proxy, GET /api/drive/file/id/:id), an inline data: image, or nothing.
 * Never a URL: every viewer would fetch it. The server refuses anything else
 * on write (unless the value is unchanged); the website shows anything else
 * as "No image".
 */

/** A Google Drive file ID. */
export const DRIVE_FILE_ID = /^[A-Za-z0-9_-]{10,200}$/;

/** An inline raster image: data:image/(png|jpeg|gif|webp);base64,... (no SVG: it can carry script). */
export function isDataImage(value: unknown): value is string {
  return typeof value === "string" && /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/]+=*$/.test(value);
}

/** Whether a value may be stored in an image field: "", null / undefined, a Drive file ID or a data image. */
export function isAllowedImageValue(value: unknown): boolean {
  if (value === undefined || value === null || value === "") return true;
  return (typeof value === "string" && DRIVE_FILE_ID.test(value)) || isDataImage(value);
}
