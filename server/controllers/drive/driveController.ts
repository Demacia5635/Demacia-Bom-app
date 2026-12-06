import { NextFunction, Request, Response } from "express";
import { GoogleDriveService, folderForUpload } from "../../services/drive/driveService";
import { recordAudit } from "../../services/records/audit";
import { cachedFile, forgetFile } from "../../services/drive/imageCache";
import { chargeMiss, missWaitSeconds } from "../../services/limits/fileMissLimiter";
import { takeDownload } from "../../services/limits/downloadLimiter";
import { recordEvent, whoOf } from "../../services/records/events";
import { updatedByOf } from "../shared/upsert";
import Part from "../../models/Part";
import Bom from "../../models/Bom";
import { FILE_FIELDS } from "../../services/drive/driveFolderPlan";
import { PUBLISH_ID, abortStaging, finishStaging, stagingFolderFor } from "../../services/drive/publishStaging";
import { viaOf } from "../../services/records/audit";
import { forgetMovedOff, rememberUpload, wasMovedOffRecently } from "../../services/auth/recentUploads";

/** The part or BOM that still points at a Drive file, if any. */
/** The part or BOM that points at this Drive file, if any (the rule for trashing one). */
export async function recordUsingFile(fileId: string): Promise<{ kind: "part" | "bom"; id: string; name?: string } | null> {
  const filter = { $or: FILE_FIELDS.map((field) => ({ [field]: fileId })) };
  const part = await Part.findOne(filter, { id: 1, name: 1 }).lean<Record<string, any>>();
  if (part) return { kind: "part", id: part.id, name: part.name };
  const bom = await Bom.findOne(filter, { id: 1, name: 1 }).lean<Record<string, any>>();
  return bom ? { kind: "bom", id: bom.id, name: bom.name } : null;
}

/** Images served with their type (and cached); anything else is a download. */
const isRasterImage = (mimeType: string) => /^image\/(png|jpeg|gif|webp|bmp)$/i.test(mimeType);

/** What a Drive file ID looks like; anything else isn't sent to Drive. */
const DRIVE_FILE_ID = /^[A-Za-z0-9_-]{10,100}$/;

const IMAGE_TYPES = ["image/png", "image/jpeg", "image/webp"];
// Blobs without a type are sent as application/octet-stream.
const CAD_TYPES = (...types: string[]) => [...types, "application/octet-stream"];
/** File types the team uploads: thumbnails, STL and Parasolid. Extension -> allowed MIME types. */
const UPLOAD_TYPES: Record<string, string[]> = {
  png: IMAGE_TYPES,
  jpg: IMAGE_TYPES,
  jpeg: IMAGE_TYPES,
  webp: IMAGE_TYPES,
  stl: CAD_TYPES("model/stl", "application/sla", "application/vnd.ms-pki.stl"),
  x_t: CAD_TYPES("application/x-parasolid"),
  x_b: CAD_TYPES("application/x-parasolid"),
};

/**
 * Runs before the upload body is read: anything but an allowed extension with
 * a MIME type that fits it gets 415, so it's never buffered.
 */
export function checkUploadType(
  req: Request<{ fileName: string; mimeType: string }>,
  res: Response,
  next: NextFunction,
) {
  const extension = /\.([a-z0-9_]+)$/.exec(req.params.fileName.toLowerCase())?.[1] ?? "";
  const mimeType = req.params.mimeType.split(";")[0].trim().toLowerCase();
  if (!UPLOAD_TYPES[extension]?.includes(mimeType)) {
    return res.status(415).json({
      message: "Only PNG, JPEG or WebP images, STL and Parasolid (.x_t, .x_b) files can be uploaded",
    });
  }
  return next();
}

export async function checkConnection(
  client: GoogleDriveService,
  req: Request,
  res: Response,
) {
  // Members see only whether Drive works; the account's email and Drive's own
  // error are for the logs and the admin's #/server (security review L6).
  const connected = await client.checkConnection();
  if (!connected.connected) console.error(">>> [DRIVE CONNECTION]", connected.error);
  if (res.locals.user?.role === "admin") return res.status(connected.connected ? 200 : 503).json(connected);
  return connected.connected
    ? res.status(200).json({ connected: true })
    : res.status(503).json({ connected: false, error: "Google Drive isn't reachable right now" });
}

export async function getFileFromId(
  client: GoogleDriveService,
  req: Request<{ fileID: string }>,
  res: Response,
  _next: NextFunction,
) {
  try {
    const fileID = req.params.fileID;
    if (!DRIVE_FILE_ID.test(fileID ?? "")) {
      return res.status(400).json({ message: "A valid file ID is required" });
    }

    // An ID the server doesn't know costs Drive requests: limited per IP
    // when they turn out not to be team files (security review M2).
    const known = client.knownTeamFile?.(fileID);
    const notFound = () => {
      if (known === undefined) chargeMiss(req);
      return res.status(404).json({ message: `File ${fileID} not found` });
    };
    if (known === undefined) {
      const wait = missWaitSeconds(req);
      if (wait > 0) {
        res.setHeader("Retry-After", String(wait));
        return res.status(429).json({ message: "Too many requests for files that don't exist. Try again later." });
      }
    }

    // STL / Parasolid aren't cached: each is a whole download, limited per
    // IP (security review M2). Every caller is charged here, not in the shared
    // load (simultaneous requests share one Drive download): before it when
    // the type is known, otherwise once the file is here (and then not sent).
    const downloadLimited = (wait: number) => {
      res.setHeader("Retry-After", String(wait));
      return res.status(429).json({ message: "Too many file downloads from here today. Try again later." });
    };
    const meta = client.cachedFileMeta?.(fileID);
    if (meta && !isRasterImage(meta.mimeType)) {
      const wait = takeDownload(req, meta.size);
      if (wait) return downloadLimited(wait);
    }

    let file: { data: Buffer; mimeType: string; hit: boolean };
    try {
      // This route is public (for <img> tags), so it may only serve files in
      // the team folders - not anything else the Google account can reach.
      // Images come from memory after the first view (services/drive/imageCache.ts);
      // only files that passed this check are ever cached.
      file = await cachedFile(fileID, async () => {
        if (!(await client.isInTeamFolders(fileID))) throw Object.assign(new Error("not in the team folders"), { code: 404 });
        return client.getFileContent(fileID);
      });
    } catch (err: any) {
      // Not a team-folder file: the same 404 as an unknown ID, without the error log.
      if (err?.message === "not in the team folders") return notFound();
      const errorDetails = err?.response?.data || err?.message || err;
      console.error(`>>> [DRIVE GET CONTENT ERROR] fileID: ${fileID}:`, errorDetails);

      if (typeof errorDetails === "object" && errorDetails?.error === "unauthorized_client") {
        console.error(">>> [CRITICAL OAUTH MISMATCH] GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET does not match the app that created GOOGLE_REFRESH_TOKEN.");
      }

      // Drive answers 404 for unknown IDs and 400 for malformed ones.
      const driveStatus = Number(err?.response?.status ?? err?.code);
      if (driveStatus === 404 || driveStatus === 400) return notFound();
      // Anything else (bad OAuth credentials, Drive outage) is the server's
      // problem, not the caller's.
      return res.status(502).json({ message: "Failed to stream file from Google Drive" });
    }

    // Images keep their type so <img> tags render them; everything else (STL,
    // Parasolid, or anything unexpected such as HTML/SVG) is sent as a plain
    // download so it can never run as a page on this server's origin.
    const image = isRasterImage(file.mimeType);
    if (!image && !(meta && !isRasterImage(meta.mimeType))) {
      const wait = takeDownload(req, file.data.length);
      if (wait) return downloadLimited(wait);
    }
    res.setHeader("Content-Type", image ? file.mimeType : "application/octet-stream");
    res.setHeader("X-Content-Type-Options", "nosniff");
    // A file's content never changes (a re-export uploads a new file with a new
    // ID): the browser keeps an image for a year without asking again. Other
    // files: a day. Shared caches (proxies, CDNs) may not keep either.
    res.setHeader("Cache-Control", image ? "private, max-age=31536000, immutable" : "private, max-age=86400");
    res.setHeader("X-Cache", file.hit ? "hit" : "miss");
    return res.status(200).send(file.data);
  } catch (err: any) {
    console.error(">>> [DRIVE CONTROLLER UNCAUGHT ERROR]:", err?.message || err);
    return res.status(500).json({ message: "Failed to stream file from Google Drive" });
  }
}

export async function uploadFile(
  client: GoogleDriveService,
  req: Request<
    { fileName: string; mimeType: string},
    unknown,
    Buffer
  >,
  res: Response,
  next: NextFunction,
) {
  try {
    // ?staging=<publishId>: a stoppable publish's upload, into its staging folder (services/drive/publishStaging.ts).
    const staging = req.query.staging;
    if (staging !== undefined && (typeof staging !== "string" || !PUBLISH_ID.test(staging))) {
      return res.status(400).json({ message: "staging must be a publish ID (a lowercase UUID)", fields: ["staging"] });
    }
    const buffer = req.body;
    let safeBuffer: Buffer;

    if (Buffer.isBuffer(buffer)) {
      safeBuffer = buffer;
    } else if (
      buffer &&
      typeof buffer === "object" &&
      "data" in buffer &&
      Array.isArray((buffer as any).data)
    ) {
      safeBuffer = Buffer.from((buffer as any).data);
    } else {
      return res.status(400).json({
        message: `Invalid buffer provided for file upload: expected Buffer, got ${typeof buffer}`,
      });
    }

    const file = await client.uploadFile({
      buffer: safeBuffer,
      fileName: req.params.fileName,
      mimeType: req.params.mimeType,
      // STL / Parasolid / image folder, by file type (its staging folder for a staged upload).
      folderId: typeof staging === "string"
        ? await stagingFolderFor(folderForUpload(req.params.fileName, req.params.mimeType), staging)
        : folderForUpload(req.params.fileName, req.params.mimeType),
    });
    // An unsigned save may point a record at it for a few hours (security review H4).
    rememberUpload(file.id);
    recordAudit(req, res, {
      action: "create", collection: "driveFile", recordId: file.id, recordName: file.name,
      changes: [{ field: "file", before: null, after: `${file.name} (${file.mimeType})${typeof staging === "string" ? ` staged for publish ${staging}` : ""}` }],
    });
    return res.status(201).json(file);
  } catch (err) {
    return next(err);
  }
}

export async function deleteFile(
  client: GoogleDriveService,
  req: Request<{ fileID: string }>,
  res: Response,
  next: NextFunction,
) {
  try {
    const id = req.params.fileID;
    if (!DRIVE_FILE_ID.test(id ?? "")) return res.status(400).json({ message: "A valid file ID is required" });
    // Without a session, only a file a save just moved a record off (a
    // publish's replaced or unticked file; security review H4).
    if (!res.locals.user && !wasMovedOffRecently(id)) {
      return res.status(403).json({
        code: "FILE_DELETE_NEEDS_SIGN_IN",
        message: "Sign in to delete this file: without signing in, only a file a save just replaced can be deleted.",
      });
    }
    // Only files in the team folders may be deleted through the API.
    if (!(await client.isInTeamFolders(id)))
      return res.status(404).json({ message: `File ${id} not found` });
    // Never a file a part or BOM still points at (security review H3). The
    // extension deletes a replaced file only after saving the record that
    // points at the new one, so its replacements still work.
    const user = await recordUsingFile(id);
    if (user) {
      return res.status(409).json({
        code: "FILE_IN_USE",
        message: `This file is still used by ${user.kind === "part" ? "part" : "assembly"} ${user.name || user.id}.`,
        usedBy: user,
      });
    }
    await client.deleteFile(id);
    forgetFile(id);
    forgetMovedOff(id);
    recordAudit(req, res, { action: "delete", collection: "driveFile", recordId: id, changes: [{ field: "file", before: id, after: "Drive's trash" }] });
    const who = updatedByOf(req).updatedBy;
    recordEvent({ kind: "drive.fileDelete", who, message: `${whoOf(who)} moved a replaced Drive file to the trash`, details: { fileId: id } });
    return res.status(204).send();
  } catch (err) {
    return next(err);
  }
}

/** Checks :publishId; answers 400 and returns null when it isn't one. */
function publishIdOf(req: Request<{ publishId: string }>, res: Response): string | null {
  const id = req.params.publishId;
  if (PUBLISH_ID.test(id ?? "")) return id;
  res.status(400).json({ message: "A publish ID (a lowercase UUID) is required", fields: ["publishId"] });
  return null;
}

/** DELETE /drive/staging/:publishId: a stopped publish. 200 { trashed, kept }, also when nothing was staged. */
export async function abortPublish(req: Request<{ publishId: string }>, res: Response, next: NextFunction) {
  try {
    const publishId = publishIdOf(req, res);
    if (!publishId) return;
    const result = await abortStaging(publishId, { who: updatedByOf(req).updatedBy || "", via: viaOf(req, res), requestId: res.locals.requestId });
    return res.status(200).json({ trashed: result.trashed, kept: result.kept, ...(result.failed ? { failed: result.failed } : {}) });
  } catch (err) {
    return next(err);
  }
}

/** POST /drive/staging/:publishId/finish: after the records are saved. 200 { moved }. */
export async function finishPublish(req: Request<{ publishId: string }>, res: Response, next: NextFunction) {
  try {
    const publishId = publishIdOf(req, res);
    if (!publishId) return;
    const result = await finishStaging(publishId);
    if (result.moved || result.folders) console.log(`[publish finish ${res.locals.requestId}] publish ${publishId}: ${result.moved} file(s) moved out of staging`);
    return res.status(200).json({ moved: result.moved, ...(result.failed ? { failed: result.failed } : {}) });
  } catch (err) {
    return next(err);
  }
}
