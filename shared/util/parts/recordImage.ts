import { DRIVE_FILE_ID, isDataImage } from "./imageSources";

/**
 * Image src for a saved part, BOM or work order, from what's stored on the
 * record (`driveFileId`, `avatarID`, or the older `imageUrl` / `thumbnailURL`,
 * the first one set). Only two forms are shown (security review L9, the same
 * list the server accepts: imageSources.ts):
 * - a Google Drive file ID → our server's open proxy, /api/drive/file/id/:id;
 * - an inline data:image/(png|jpeg|gif|webp) URL, as it is.
 * Anything else (a URL, a path) gives "": callers show their "No image"
 * placeholder, so a planted URL is never fetched by the people viewing it.
 */
export interface RecordWithImage {
  driveFileId?: string;
  avatarID?: string;
  imageUrl?: string;
  thumbnailURL?: string;
}

export function recordImageSrc(record: RecordWithImage | null | undefined): string {
  if (!record) return "";
  const value = [record.driveFileId, record.avatarID, record.imageUrl, record.thumbnailURL]
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .find(Boolean);
  if (!value) return "";
  if (DRIVE_FILE_ID.test(value)) return `/api/drive/file/id/${value}`;
  return isDataImage(value) ? value : "";
}
