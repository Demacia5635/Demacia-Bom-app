import { drive as driveApi, type drive_v3 } from "@googleapis/drive";
import type { OAuth2Client } from "google-auth-library";
import { Readable } from "stream";
import { google as googleConfig } from "../../config";

/** Longest wait for one Drive request; uploads (up to 20 MB) get longer. */
const DRIVE_TIMEOUT_MS = 30_000;
const DRIVE_UPLOAD_TIMEOUT_MS = 120_000;

const IMAGE_FOLDER_ID = googleConfig.imageFolderId;
const STL_FOLDER_ID = googleConfig.stlFolderId;
const PARASOLID_FOLDER_ID = googleConfig.parasolidFolderId;
const CNC_FOLDER_ID = googleConfig.cncFolderId;
const DRAWINGS_FOLDER_ID = googleConfig.drawingsFolderId;

for (const [name, value] of [
  ["GOOGLE_DRIVE_IMAGE_FOLDER_ID", IMAGE_FOLDER_ID],
  ["GOOGLE_DRIVE_STL_FOLDER_ID", STL_FOLDER_ID],
  ["GOOGLE_DRIVE_PARASOLID_FOLDER_ID", PARASOLID_FOLDER_ID],
]) {
  if (!value) console.warn(`[googleDriveService] ${name} is not set.`);
}

/**
 * Drive folder for an uploaded file, chosen by its type: STL files go to the
 * STL folder, Parasolid files to the Parasolid folder, everything else
 * (thumbnails) to the image folder.
 */
export function folderForUpload(fileName: string, mimeType: string): string {
  const name = fileName.toLowerCase();
  const mime = mimeType.toLowerCase();
  if (name.endsWith(".stl") || mime.includes("stl")) return STL_FOLDER_ID;
  if (/\.x_[tb]$/.test(name) || mime.includes("parasolid")) return PARASOLID_FOLDER_ID;
  return IMAGE_FOLDER_ID;
}

interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  createdTime?: string;
  modifiedTime?: string;
  webViewLink?: string;
  webContentLink?: string;
  parents?: string[];
}

interface UploadFileParams {
  fileName: string;
  mimeType: string;
  buffer: Buffer;
  folderId?: string;
}

/** The team's Drive folders (images, STL, Parasolid, CNC files, drawings) that the API may touch. */
export function isTeamFolder(folderId: string): boolean {
  return !!folderId && [IMAGE_FOLDER_ID, STL_FOLDER_ID, PARASOLID_FOLDER_ID, CNC_FOLDER_ID, DRAWINGS_FOLDER_ID].filter(Boolean).includes(folderId);
}

const FOLDER_MIME = "application/vnd.google-apps.folder";
/** The organizer's pace: at most one Drive request per this many ms. */
const ORGANIZE_MIN_INTERVAL_MS = 200;
/** Retries of one organizer request on rate limits and server errors. */
const ORGANIZE_RETRIES = 5;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Drive asking us to slow down (429, 403 rate limit) or failing on its side (5xx). */
function isRetryableDriveError(err: any): boolean {
  const status = Number(err?.response?.status ?? err?.code);
  if (status === 429 || status >= 500) return true;
  if (status !== 403) return false;
  const reasons: string[] = (err?.response?.data?.error?.errors ?? err?.errors ?? []).map((e: any) => e?.reason);
  return reasons.some((r) => r === "rateLimitExceeded" || r === "userRateLimitExceeded");
}

/** Most file IDs remembered by isInTeamFolders. */
const TEAM_FILE_CACHE_MAX = 5000;
/**
 * "Not a team file" answers are kept apart (security review M2), fewer and
 * for a short time, so made-up IDs sent to the public file route can't push
 * the real files out of the cache above.
 */
const NOT_TEAM_FILE_CACHE_MAX = 1000;
const NOT_TEAM_FILE_TTL_MS = 10 * 60 * 1000;
/** Deepest folder nesting isInTeamFolders follows up to a type folder. */
const MAX_FOLDER_DEPTH = 20;

export class GoogleDriveService {
  private drive: drive_v3.Drive;

  constructor(oauth2Client: OAuth2Client) {
    // Without a timeout a stuck Drive request would hang the save that waits on it.
    this.drive = driveApi({ version: "v3", auth: oauth2Client, timeout: DRIVE_TIMEOUT_MS });
  }

  /** fileId -> whether it's inside one of the team folders (at any depth). */
  private teamFileCache = new Map<string, true>();
  /** fileId -> until when it's known NOT to be a team file (or unknown to Drive). */
  private notTeamFileCache = new Map<string, number>();
  /** folderId -> whether it is, or is inside, one of the team folders. */
  private teamFolderCache = new Map<string, boolean>();

  /** Team files' type and size, learnt with their folder (the public route's download limit, M2). */
  private teamFileMeta = new Map<string, { mimeType: string; size: number }>();

  /** A file's or folder's parent folder IDs; null if Drive doesn't know the ID. */
  private async parentsOf(id: string, withMeta = false): Promise<string[] | null> {
    try {
      const res = await this.drive.files.get({ fileId: id, fields: withMeta ? "parents,mimeType,size" : "parents" });
      if (withMeta && typeof res.data.mimeType === "string") {
        if (this.teamFileMeta.size >= TEAM_FILE_CACHE_MAX) this.teamFileMeta.delete(this.teamFileMeta.keys().next().value!);
        this.teamFileMeta.set(id, { mimeType: res.data.mimeType, size: Number(res.data.size) || 0 });
      }
      return res.data.parents ?? [];
    } catch (err: any) {
      const status = Number(err?.response?.status ?? err?.code);
      if (status === 404 || status === 400) return null;
      throw err; // Drive/OAuth failure: the caller mustn't cache an answer.
    }
  }

  /**
   * Whether a folder is one of the three type folders or inside one, at any
   * depth (the files are sorted into assembly folders inside them). Walks the
   * parents upward; every folder's answer is cached, so a new folder costs one
   * request.
   */
  private async isTeamFolderOrInside(folderId: string, depth = 0): Promise<boolean> {
    if (isTeamFolder(folderId)) return true;
    const cached = this.teamFolderCache.get(folderId);
    if (cached !== undefined) return cached;
    if (depth >= MAX_FOLDER_DEPTH) return false;

    const parents = await this.parentsOf(folderId);
    let inside = false;
    for (const parent of parents ?? []) {
      if (await this.isTeamFolderOrInside(parent, depth + 1)) {
        inside = true;
        break;
      }
    }
    if (this.teamFolderCache.size >= TEAM_FILE_CACHE_MAX) {
      this.teamFolderCache.delete(this.teamFolderCache.keys().next().value!);
    }
    this.teamFolderCache.set(folderId, inside);
    return inside;
  }

  /**
   * Whether a file is inside one of the team folders, directly or in a
   * folder under them. The API must not read or delete anything else the
   * Google account can reach. Answers are cached (files only move between
   * folders inside the team folders), so each file costs one metadata request
   * per server start, plus one per folder not seen before. Unknown/malformed
   * IDs answer false.
   */
  async isInTeamFolders(fileId: string): Promise<boolean> {
    const known = this.knownTeamFile(fileId);
    if (known !== undefined) return known;

    const parents = await this.parentsOf(fileId, true);
    let inTeam = false;
    for (const parent of parents ?? []) {
      if (await this.isTeamFolderOrInside(parent)) {
        inTeam = true;
        break;
      }
    }

    // Forget the oldest entry when full (Maps keep insertion order).
    if (inTeam) {
      if (this.teamFileCache.size >= TEAM_FILE_CACHE_MAX) this.teamFileCache.delete(this.teamFileCache.keys().next().value!);
      this.teamFileCache.set(fileId, true);
    } else {
      if (this.notTeamFileCache.size >= NOT_TEAM_FILE_CACHE_MAX) this.notTeamFileCache.delete(this.notTeamFileCache.keys().next().value!);
      this.notTeamFileCache.set(fileId, Date.now() + NOT_TEAM_FILE_TTL_MS);
      this.teamFileMeta.delete(fileId);
    }
    return inTeam;
  }

  /** A file's type and size if isInTeamFolders learnt them (no Drive request). */
  cachedFileMeta(fileId: string): { mimeType: string; size: number } | undefined {
    return this.teamFileMeta.get(fileId);
  }

  /** isInTeamFolders' cached answer, or undefined when it would ask Drive. */
  knownTeamFile(fileId: string, now = Date.now()): boolean | undefined {
    if (this.teamFileCache.has(fileId)) return true;
    const until = this.notTeamFileCache.get(fileId);
    if (until === undefined) return undefined;
    if (until > now) return false;
    this.notTeamFileCache.delete(fileId);
    return undefined;
  }

  /** For #/server and tests: how many answers each cache holds. */
  teamFileCacheStats() {
    return { teamFiles: this.teamFileCache.size, notTeamFiles: this.notTeamFileCache.size };
  }

  async getFile(fileId: string): Promise<DriveFile> {
    const res = await this.drive.files.get({
      fileId,
      fields:
        "id, name, mimeType, size, createdTime, modifiedTime, parents, webViewLink, webContentLink",
    });

    return this.mapFile(res.data);
  }

  /** A file's bytes, with the content type Google Drive reports for it. */
  async getFileContent(fileId: string): Promise<{ data: Buffer; mimeType: string }> {
    const res = await this.drive.files.get(
      { fileId, alt: "media" },
      { responseType: "arraybuffer" },
    );

    // gaxios 7 returns a fetch Headers object (bracket lookup is always
    // undefined); older versions returned a plain object.
    const headers = res.headers as unknown as Headers | Record<string, unknown> | undefined;
    const header =
      headers && typeof (headers as Headers).get === "function"
        ? (headers as Headers).get("content-type")
        : (headers as Record<string, unknown> | undefined)?.["content-type"];
    return {
      data: Buffer.from(res.data as ArrayBuffer),
      mimeType: typeof header === "string" ? header : "",
    };
  }

  /**
   * Uploads a new file. Every call creates a file: clients replace a file by
   * uploading the new one and then deleting the old one.
   */
  async uploadFile(params: UploadFileParams): Promise<DriveFile> {
    this.assertImageFolderConfigured();
    const { fileName, mimeType, buffer, folderId } = params;

    // Convert input to a clean Node.js Buffer if necessary
    const safeBuffer = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);

    const res = await this.drive.files.create({
      requestBody: {
        name: fileName,
        parents: [folderId ?? IMAGE_FOLDER_ID],
      },
      media: {
        mimeType,
        body: Readable.from(safeBuffer),
      },
      fields:
        "id, name, mimeType, size, createdTime, modifiedTime, webViewLink, webContentLink, parents",
    }, { timeout: DRIVE_UPLOAD_TIMEOUT_MS });

    return this.mapFile(res.data);
  }

  /**
   * Moves the file to Drive's trash rather than deleting it for good, so a
   * wrong publish can be undone from Drive. Drive empties its trash itself
   * after 30 days.
   */
  async deleteFile(fileId: string): Promise<void> {
    await this.drive.files.update({ fileId, requestBody: { trashed: true } });
    this.teamFileCache.delete(fileId);
    this.notTeamFileCache.delete(fileId);
  }

  // ---- Sorting files into folders (services/drive/driveOrganizer.ts) ----
  // These run in the background, so they're throttled to stay well under
  // Drive's rate limits and retried when Drive says to slow down.

  private lastOrganizeCall = 0;
  private organizeQueue: Promise<unknown> = Promise.resolve();

  /** Runs one Drive request for the organizer: throttled, retried on rate limits and 5xx. */
  private organizeCall<T>(run: () => Promise<T>): Promise<T> {
    const result = this.organizeQueue.then(async () => {
      for (let attempt = 0; ; attempt++) {
        const wait = this.lastOrganizeCall + ORGANIZE_MIN_INTERVAL_MS - Date.now();
        if (wait > 0) await sleep(wait);
        this.lastOrganizeCall = Date.now();
        try {
          return await run();
        } catch (err) {
          if (attempt >= ORGANIZE_RETRIES || !isRetryableDriveError(err)) throw err;
          await sleep(1000 * 2 ** attempt + Math.random() * 500);
        }
      }
    });
    // The next call waits for this one, whether it worked or not.
    this.organizeQueue = result.catch(() => undefined);
    return result;
  }

  /** Where a file is: its name, parents and whether it's trashed; null if Drive doesn't know it. */
  async fileLocation(fileId: string): Promise<{ name: string; parents: string[]; trashed: boolean; isFolder: boolean } | null> {
    try {
      const res = await this.organizeCall(() =>
        this.drive.files.get({ fileId, fields: "name, parents, trashed, mimeType" }),
      );
      return {
        name: res.data.name ?? "",
        parents: res.data.parents ?? [],
        trashed: !!res.data.trashed,
        isFolder: res.data.mimeType === FOLDER_MIME,
      };
    } catch (err: any) {
      const status = Number(err?.response?.status ?? err?.code);
      if (status === 404 || status === 400) return null;
      throw err;
    }
  }

  /**
   * The folder with this name directly inside `parentId` (the oldest one if
   * there are several). With `create`, makes it when missing; without, answers
   * null (a dry run).
   */
  async findOrCreateFolder(name: string, parentId: string, create: boolean): Promise<string | null> {
    // Drive's query syntax: backslashes and single quotes are escaped with a backslash.
    const escaped = name.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    const res = await this.organizeCall(() =>
      this.drive.files.list({
        q: `name = '${escaped}' and '${parentId}' in parents and mimeType = '${FOLDER_MIME}' and trashed = false`,
        fields: "files(id, createdTime)",
        orderBy: "createdTime",
        pageSize: 10,
      }),
    );
    const existing = res.data.files?.[0]?.id;
    if (existing) return existing;
    if (!create) return null;
    const created = await this.organizeCall(() =>
      this.drive.files.create({
        requestBody: { name, mimeType: FOLDER_MIME, parents: [parentId] },
        fields: "id",
      }),
    );
    // A folder made under a team folder is inside the team folders.
    this.teamFolderCache.set(created.data.id!, true);
    return created.data.id!;
  }

  /**
   * Every file and folder the Drive account can see that isn't trashed (the
   * fields the #/files overview needs), 1000 per request.
   */
  async listAllFiles(): Promise<{ id: string; name: string; mimeType: string; size: number; parents: string[]; modifiedTime?: string }[]> {
    const files: { id: string; name: string; mimeType: string; size: number; parents: string[]; modifiedTime?: string }[] = [];
    let pageToken: string | undefined;
    do {
      const res = await this.organizeCall(() =>
        this.drive.files.list({
          q: "trashed = false",
          fields: "nextPageToken, files(id, name, mimeType, size, parents, modifiedTime)",
          pageSize: 1000,
          pageToken,
        }),
      );
      for (const f of res.data.files ?? []) {
        files.push({
          id: f.id!,
          name: f.name ?? "",
          mimeType: f.mimeType ?? "",
          size: Number(f.size ?? 0) || 0,
          parents: f.parents ?? [],
          modifiedTime: f.modifiedTime ?? undefined,
        });
      }
      pageToken = res.data.nextPageToken ?? undefined;
    } while (pageToken);
    return files;
  }

  /** Moves a file into `toFolderId`, out of `fromFolderIds`. Its ID and links don't change. */
  async moveFile(fileId: string, toFolderId: string, fromFolderIds: string[]): Promise<void> {
    await this.organizeCall(() =>
      this.drive.files.update({
        fileId,
        addParents: toFolderId,
        removeParents: fromFolderIds.join(","),
        fields: "id, parents",
      }),
    );
  }

  // ---- Publish staging (services/drive/publishStaging.ts) ----
  // A publish waits on these, so they don't join the organizer's slow queue;
  // they're only retried when Drive says to slow down.

  private async stagingCall<T>(run: () => Promise<T>): Promise<T> {
    for (let attempt = 0; ; attempt++) {
      try {
        return await run();
      } catch (err) {
        if (attempt >= ORGANIZE_RETRIES || !isRetryableDriveError(err)) throw err;
        await sleep(500 * 2 ** attempt + Math.random() * 300);
      }
    }
  }

  /**
   * What's directly inside a folder (not trashed): with `foldersNamed`, only
   * the folders with that name; without, only the files (no folders).
   * Oldest first.
   */
  async listChildren(folderId: string, foldersNamed?: string): Promise<{ id: string; name: string; createdTime?: string }[]> {
    const escaped = foldersNamed?.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
    const q = `'${folderId}' in parents and trashed = false and `
      + (escaped !== undefined ? `mimeType = '${FOLDER_MIME}' and name = '${escaped}'` : `mimeType != '${FOLDER_MIME}'`);
    return this.listQuery(q);
  }

  /** All the folders directly inside a folder (not trashed), oldest first. */
  async listSubfolders(folderId: string): Promise<{ id: string; name: string; createdTime?: string }[]> {
    return this.listQuery(`'${folderId}' in parents and trashed = false and mimeType = '${FOLDER_MIME}'`);
  }

  private async listQuery(q: string): Promise<{ id: string; name: string; createdTime?: string }[]> {
    const found: { id: string; name: string; createdTime?: string }[] = [];
    let pageToken: string | undefined;
    do {
      const res = await this.stagingCall(() =>
        this.drive.files.list({ q, fields: "nextPageToken, files(id, name, createdTime)", orderBy: "createdTime", pageSize: 1000, pageToken }),
      );
      for (const f of res.data.files ?? []) found.push({ id: f.id!, name: f.name ?? "", createdTime: f.createdTime ?? undefined });
      pageToken = res.data.nextPageToken ?? undefined;
    } while (pageToken);
    return found;
  }

  /** Makes a folder inside `parentId` (a team folder or inside one). */
  async createFolder(name: string, parentId: string): Promise<string> {
    const created = await this.stagingCall(() =>
      this.drive.files.create({ requestBody: { name, mimeType: FOLDER_MIME, parents: [parentId] }, fields: "id" }),
    );
    this.teamFolderCache.set(created.data.id!, true);
    return created.data.id!;
  }

  /** moveFile without the organizer's queue. Its ID and links don't change. */
  async moveFileNow(fileId: string, toFolderId: string, fromFolderId: string): Promise<void> {
    await this.stagingCall(() =>
      this.drive.files.update({ fileId, addParents: toFolderId, removeParents: fromFolderId, fields: "id" }),
    );
  }

  /**
   * Renames and/or moves a file in one request (production files' archive
   * moves, services/productionFiles). Its ID doesn't change.
   */
  async updateFileNow(fileId: string, change: { name?: string; toFolderId?: string; fromFolderIds?: string[] }): Promise<void> {
    await this.stagingCall(() =>
      this.drive.files.update({
        fileId,
        ...(change.toFolderId ? { addParents: change.toFolderId, removeParents: (change.fromFolderIds ?? []).join(",") } : {}),
        ...(change.name !== undefined ? { requestBody: { name: change.name } } : {}),
        fields: "id",
      }),
    );
  }

  /** The oldest folder with this name directly inside `parentId`, made when missing (not queued: an upload waits on it). */
  async folderNow(name: string, parentId: string): Promise<string> {
    const found = await this.listChildren(parentId, name);
    if (found[0]) {
      this.teamFolderCache.set(found[0].id, true);
      return found[0].id;
    }
    return this.createFolder(name, parentId);
  }

  /** Moves a file or folder to Drive's trash (a folder takes what's inside with it). */
  async trashNow(fileId: string): Promise<void> {
    await this.stagingCall(() => this.drive.files.update({ fileId, requestBody: { trashed: true } }));
    this.teamFileCache.delete(fileId);
    this.notTeamFileCache.delete(fileId);
  }

  /** Takes a file out of Drive's trash (the admin's restore of an obsolete production file). */
  async untrashNow(fileId: string): Promise<void> {
    await this.stagingCall(() => this.drive.files.update({ fileId, requestBody: { trashed: false } }));
  }

  private assertImageFolderConfigured() {
    if (!IMAGE_FOLDER_ID) {
      throw new Error(
        "GOOGLE_DRIVE_IMAGE_FOLDER_ID is not set. Add it to your environment variables.",
      );
    }
  }

  async checkConnection(): Promise<
    | { connected: true; user: string | undefined }
    | { connected: false; error: string }
  > {
    try {
      const res = await this.drive.about.get({ fields: "user(emailAddress)" });
      return {
        connected: true,
        user: res.data.user?.emailAddress ?? undefined,
      };
    } catch (err: any) {
      return {
        connected: false,
        error: err?.message ?? "Unknown error connecting to Google Drive",
      };
    }
  }

  private mapFile(file: drive_v3.Schema$File): DriveFile {
    return {
      id: file.id!,
      name: file.name!,
      mimeType: file.mimeType!,
      size: file.size ?? undefined,
      createdTime: file.createdTime ?? undefined,
      modifiedTime: file.modifiedTime ?? undefined,
      webViewLink: file.webViewLink ?? undefined,
      webContentLink: file.webContentLink ?? undefined,
      parents: file.parents ?? undefined,
    };
  }
}

export function createGoogleDriveService(
  oauth2Client: OAuth2Client,
): GoogleDriveService {
  return new GoogleDriveService(oauth2Client);
}