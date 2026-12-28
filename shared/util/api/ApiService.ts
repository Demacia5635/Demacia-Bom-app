import { apiUrl, serverUrl } from "../../../src/util/backendHost";
import { showToast } from "../misc/toast";
import { describeError, errorSentence } from "./friendlyError";
import { strings } from "./api.strings";
import { recordApi } from "../debug/trail";

const { t } = strings;

export interface ApiError {
  message: string;
  statusCode?: number;
  /** The server's error code (e.g. "CONFLICT", "NOT_FOUND"), when it sent one. */
  code?: string;
  /** The server's id for the request, for its logs, when it sent one. */
  requestId?: string;
}

/** The rest of the server's error reply ({ code, message, fields?, requestId }). */
interface ApiErrorDetails {
  code?: string;
  requestId?: string;
  /** Problems by field name, when the server names them. */
  fields?: Record<string, unknown>;
  about?: ErrorAbout;
  pendingPick?: PendingPick;
}

/**
 * POST /auth/google with the team's shared account (403 NAME_REQUIRED): the
 * token that picks the member (10 minutes, one pick; not a session). Only
 * read by the sign-in; never shown.
 */
export interface PendingPick {
  token: string;
  expiresAt?: string;
}

/**
 * What the problem is about, from the server's reply (its conflictsWith /
 * usedBy / deletion), for messages that name it: plain text values only.
 */
export interface ErrorAbout {
  /** The other item's name (catalog number taken, file in use, same name). */
  name?: string;
  /** The other item's catalog number. */
  catalogNumber?: string;
  /**
   * "part" or "bom": the item using a file (usedBy.kind), or the one whose
   * catalog number this would take (from the route: /db/bom/… is an assembly).
   */
  kind?: string;
  /** The longest a text may be, in characters (TEXT_TOO_LONG). */
  max?: number;
  /** A deleted work order's deletion state ("pending" = waiting for the admin). */
  deletionState?: string;
}

/**
 * What fetchFromApi throws: a real Error (stack trace, `instanceof`) with the
 * ApiError shape callers read (`message`, `statusCode`, and `code` /
 * `requestId` / `fields` when the server's error reply has them).
 */
export class ApiRequestError extends Error implements ApiError {
  statusCode?: number;
  code?: string;
  requestId?: string;
  fields?: Record<string, unknown>;
  about?: ErrorAbout;
  pendingPick?: PendingPick;
  constructor(message: string, statusCode?: number, details: ApiErrorDetails = {}) {
    super(message);
    this.name = "ApiRequestError";
    this.statusCode = statusCode;
    this.code = details.code;
    this.requestId = details.requestId;
    this.fields = details.fields;
    this.about = details.about;
    if (details.pendingPick) this.pendingPick = details.pendingPick;
  }
}

/** The error reply's code / requestId / fields, keeping only values of the right type. */
function errorDetails(body: unknown, endpoint = ""): ApiErrorDetails {
  if (!body || typeof body !== "object" || Array.isArray(body)) return {};
  const { code, requestId, fields, conflictsWith, usedBy, deletion, max, pendingToken, expiresAt } = body as Record<string, unknown>;
  const text = (o: unknown, key: string): string | undefined => {
    const v = o && typeof o === "object" ? (o as Record<string, unknown>)[key] : undefined;
    return typeof v === "string" && v.trim() ? v.trim().slice(0, 200) : undefined;
  };
  const about: ErrorAbout = {
    name: text(conflictsWith, "name") ?? text(usedBy, "name"),
    catalogNumber: text(conflictsWith, "catalogNumber"),
    kind: text(usedBy, "kind") ?? (conflictsWith && typeof conflictsWith === "object" ? (endpoint.startsWith("/db/bom") ? "bom" : "part") : undefined),
    max: typeof max === "number" && Number.isFinite(max) && max > 0 ? max : undefined,
    deletionState: text(deletion, "state"),
  };
  const known = Object.values(about).some((v) => v !== undefined);
  return {
    code: typeof code === "string" ? code : undefined,
    requestId: typeof requestId === "string" ? requestId : undefined,
    fields: fields && typeof fields === "object" && !Array.isArray(fields) ? (fields as Record<string, unknown>) : undefined,
    ...(known ? { about } : {}),
    ...(code === "NAME_REQUIRED" && typeof pendingToken === "string" && pendingToken
      ? { pendingPick: { token: pendingToken, ...(typeof expiresAt === "string" ? { expiresAt } : {}) } }
      : {}),
  };
}

/** Who saves, sent as X-Updated-By on writes (stored as the record's updatedBy). */
let updatedBy: string | null = null;

/**
 * Names who fetchFromApi's writes come from (the server stores it as
 * `updatedBy`): the extension sets the Onshape user's name. The website
 * doesn't: its saves are signed in, and the server takes the name from the
 * session. Unset, no header is sent; a call's own X-Updated-By header wins.
 */
export function setUpdatedBy(name: string | null): void {
  updatedBy = name;
}

/**
 * The X-Updated-By header (empty until setUpdatedBy), for requests that don't
 * go through fetchFromApi (the extension's Drive upload / delete). Header
 * values can't carry non-ASCII (Hebrew names): URL-encoded, as the server expects.
 */
export function updatedByHeader(): Record<string, string> {
  return updatedBy ? { "X-Updated-By": encodeURIComponent(updatedBy) } : {};
}

/**
 * The website's sign-in (util/auth.ts): its token goes with every request as
 * `Authorization: Bearer`, and a "sign in required" answer (401
 * SIGN_IN_REQUIRED: the token expired or the email left the team list) tells
 * it so. Unset (the extension), nothing is sent.
 */
interface AuthHooks {
  getToken: () => string | null;
  onSignInRequired: () => void;
  /**
   * 401 NAME_REQUIRED: signed in with the shared team account but no person
   * picked yet: ask for a first name (not a sign-out). The error is still thrown.
   */
  onNameRequired?: () => void;
}
let authHooks: AuthHooks | null = null;

export function setAuthHooks(hooks: AuthHooks | null): void {
  authHooks = hooks;
}

/**
 * `Authorization: Bearer <token>` for the signed-in session ({} when none),
 * for requests that don't go through fetchFromApi (the extension's Drive
 * uploads and deletes, its usage statistics).
 */
export function authHeader(): Record<string, string> {
  const token = authHooks?.getToken() ?? null;
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/**
 * The website's "being updated" screen (util/serverStatus.ts) hears how
 * requests go: an answer, the server's 503 while it deploys / starts /
 * lost its database, no answer at all, or a request still running after 5 s.
 * Unset (the extension), nothing happens.
 */
export type ServerTrouble = "DEPLOYING" | "STARTING" | "DB_UNAVAILABLE" | "NO_ANSWER";
interface ServerHooks {
  onAnswer: () => void;
  onTrouble: (kind: ServerTrouble, retryAfterSeconds?: number) => void;
  onSlow: () => void;
}
let serverHooks: ServerHooks | null = null;

export function setServerHooks(hooks: ServerHooks | null): void {
  serverHooks = hooks;
}

const SLOW_MS = 5000;
const UPDATE_CODES = new Set(["DEPLOYING", "STARTING", "DB_UNAVAILABLE"]);

export async function fetchFromApi<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
  const secret = import.meta.env.VITE_CLIENT_SECRET;

  if (!secret) {
    throw new ApiRequestError("VITE_CLIENT_SECRET is missing from environment variables.", undefined, { code: "NO_SECRET" });
  }

  const targetUrl = apiUrl(endpoint);
  const method = (options.method ?? "GET").toUpperCase();
  const started = Date.now();
  const authToken = authHooks?.getToken() ?? null;

  // Still waiting after 5 s: the screen checks whether the server answers at all.
  const slowTimer = serverHooks ? setTimeout(() => serverHooks?.onSlow(), SLOW_MS) : undefined;
  try {
    const response = await fetch(targetUrl, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        "Accept": "application/json",
        "x-client-secret": secret,
        ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        // Who saves, on writes (updatedByHeader).
        ...((options.method ?? "GET").toUpperCase() !== "GET" ? updatedByHeader() : {}),
        ...options.headers, // Merge custom headers
      },
    });

    clearTimeout(slowTimer);
    // The trail of steps for an unexpected error's details (shape only: no ids, query or body).
    if (response.ok) recordApi(method, endpoint, response.status, Date.now() - started);
    // Safely read response as text first to prevent HTML parsing crashes
    const text = await response.text();
    let parsedData: any = null;

    if (text) {
      try {
        parsedData = JSON.parse(text);
      } catch {
        // If it fails to parse and looks like HTML, the API endpoint is missing
        if (text.trim().startsWith("<")) {
          throw new ApiRequestError(
            `Server returned HTML instead of JSON. The endpoint '${endpoint}' might not exist on the backend.`,
            response.status || 404,
            { code: "NOT_JSON" },
          );
        }
        throw new ApiRequestError("Failed to parse API response as JSON.", response.status || 500, { code: "NOT_JSON" });
      }
    }

    if (response.status === 503 && UPDATE_CODES.has(parsedData?.code)) {
      const retryAfter = Number(response.headers.get("Retry-After")) || undefined;
      serverHooks?.onTrouble(parsedData.code as ServerTrouble, retryAfter);
    } else {
      serverHooks?.onAnswer();
    }

    if (!response.ok) {
      if (response.status === 401 && parsedData?.code === "SIGN_IN_REQUIRED" && authToken) authHooks?.onSignInRequired();
      if (response.status === 401 && parsedData?.code === "NAME_REQUIRED" && authToken) authHooks?.onNameRequired?.();
      let message: string = parsedData?.message || `Failed request to ${endpoint}: ${response.statusText}`;
      // The read limit (database reads without a session) doesn't apply to signed-in
      // members: say so to a visitor. Not on other 429s (e.g. wrong admin secrets).
      if (response.status === 429 && !authToken && endpoint.startsWith("/db/")) message += " Signing in removes this limit.";
      const details = errorDetails(parsedData, endpoint);
      recordApi(method, endpoint, response.status, Date.now() - started, details.requestId);
      throw new ApiRequestError(message, response.status, details);
    }

    return parsedData as T;
  } catch (err: any) {
    clearTimeout(slowTimer);
    // Our own errors, and a cancelled request (AbortController), go out as they are.
    if (err instanceof ApiRequestError || err?.name === "AbortError") throw err;
    // No answer at all: the server is asleep or switching versions (Render's own
    // 502 / 503 has no CORS headers, so fetch just fails).
    serverHooks?.onTrouble("NO_ANSWER");
    recordApi(method, endpoint, undefined, Date.now() - started);
    throw new ApiRequestError(err?.message || "Network error occurred.", undefined, { code: "NO_ANSWER" });
  }
}

/**
 * Downloads a file saved in Google Drive (the STL / Parasolid files saved on
 * publish) and tells the user if it fails, for download buttons.
 */
export async function downloadDriveFile(fileId: string, filename: string): Promise<void> {
  try {
    await downloadFile(`/api/drive/file/id/${encodeURIComponent(fileId)}`, filename);
  } catch (err: any) {
    console.error("Failed to download file:", err);
    const d = describeError(err, "Downloading a file");
    showToast(errorSentence(t("downloadFailed"), d), "error", d.detail || undefined);
  }
}

/**
 * A file the server sent, as a Blob. The server may send the bytes as they
 * are, or as a serialized Node Buffer ({ type: "Buffer", data: [...] }). Any
 * other content, JSON included (a .json file), is the file itself.
 */
async function fileBlobFromResponse(response: Response, mimeType?: string): Promise<Blob> {
  const arrayBuffer = await response.arrayBuffer();
  const looksLikeJson = new Uint8Array(arrayBuffer, 0, Math.min(1, arrayBuffer.byteLength))[0] === 0x7b; // "{"
  if (looksLikeJson) {
    try {
      const json = JSON.parse(new TextDecoder().decode(arrayBuffer));
      if (json?.type === "Buffer" && Array.isArray(json.data)) {
        return new Blob([new Uint8Array(json.data)], { type: mimeType ?? "application/octet-stream" });
      }
    } catch {
      // Not JSON after all: the bytes are the file.
    }
  }
  const responseContentType = response.headers.get("content-type") ?? "application/octet-stream";
  return new Blob([arrayBuffer], { type: mimeType ?? responseContentType });
}

/**
 * A file saved in Google Drive (an STL / Parasolid saved on publish), as a
 * Blob: the same request as downloadDriveFile. Throws when it fails.
 */
export function fetchDriveFileBlob(fileId: string): Promise<Blob> {
  return fetchFileBlob(`/api/drive/file/id/${encodeURIComponent(fileId)}`);
}

/** Saves a Blob as a download named `filename`, never opening it; the blob URL is revoked a minute later. */
export function saveBlob(blob: Blob, filename: string): void {
  const objectUrl = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename || "file";
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();

  document.body.removeChild(link);
  // Not straight away: some browsers start the download after click() returns,
  // and would cancel it if the URL were already gone.
  setTimeout(() => window.URL.revokeObjectURL(objectUrl), 60_000);
}

async function downloadFile(
  url: string,
  filename: string,
  mimeType?: string
): Promise<void> {
  saveBlob(await fetchFileBlob(url, mimeType), filename);
}

async function fetchFileBlob(url: string, mimeType?: string): Promise<Blob> {
  const secret = import.meta.env.VITE_CLIENT_SECRET;
  if (!secret) {
    throw new Error("VITE_CLIENT_SECRET is missing from environment variables.");
  }

  const targetUrl = serverUrl(url);

  const response = await fetch(targetUrl, {
    headers: {
      "x-client-secret": secret,
    },
  });

  if (!response.ok) {
    throw new Error(`Download failed with status ${response.status}`);
  }

  return fileBlobFromResponse(response, mimeType);
}

// Image loading lives in images.ts and shared/components/AuthenticatedImage.tsx; these
// stay importable from here for existing callers (the extension panel).
export { fetchImageBlob, setOnshapeImageCache, setOnshapeImageListener } from "../parts/images";
