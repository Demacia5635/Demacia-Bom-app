/**
 * The shell's side of an `onshape` / `image` bridge request: the allow-list,
 * the URL built on the tab's own Onshape server, the user's session
 * (credentials: include), the XSRF header for the one write, a timeout, and
 * where redirects ended. The reply body is an ArrayBuffer for the panel.
 */
import { checkOnshapeRequest, isOnshapeResponseUrl, onshapeUrl } from "../../common/bridge/allowList";
import { DEFAULT_TIMEOUT_MS, MAX_TIMEOUT_MS, type ErrorCode, type FetchReply } from "../../common/bridge/protocol";

const JSON_ACCEPT = "application/json;charset=UTF-8; qs=0.09";

export class BridgeError extends Error {
  readonly code: ErrorCode;
  constructor(code: ErrorCode, message: string) {
    super(message);
    this.code = code;
  }
}

/** The XSRF-TOKEN cookie Onshape wants echoed on writes (null: not signed in to Onshape). */
async function xsrfToken(server: string): Promise<string | null> {
  const cookie = await chrome.cookies.get({ url: server, name: "XSRF-TOKEN" });
  return cookie ? decodeURIComponent(cookie.value) : null;
}

export interface OnshapeRequest {
  method: unknown;
  path: unknown;
  body?: unknown;
  timeoutMs?: unknown;
  /** "binary" for exports and images (Accept: any type), else JSON (as onshapeFetch did). */
  accept?: unknown;
}

/** Forwards one allowed request to `server` (the tab's Onshape server). */
export async function forwardOnshapeRequest(server: string | null, request: OnshapeRequest): Promise<FetchReply> {
  if (!server) throw new BridgeError("BAD_REQUEST", "This panel's tab isn't an Onshape document");
  const method = request.method === "POST" ? "POST" : request.method === "GET" ? "GET" : String(request.method);
  const allowed = checkOnshapeRequest(method, request.path, request.body);
  if (allowed.ok === false) throw new BridgeError("NOT_ALLOWED", allowed.reason);
  const url = onshapeUrl(server, allowed.path);
  if (!url) throw new BridgeError("NOT_ALLOWED", "The request's URL didn't stay on the checked path");

  const headers: Record<string, string> = { Accept: request.accept === "binary" && method === "GET" ? "*/*" : JSON_ACCEPT };
  let body: string | undefined;
  if (method === "POST") {
    const token = await xsrfToken(server);
    if (!token) throw new BridgeError("NO_SESSION", "No Onshape session found. Sign in to Onshape in this browser.");
    headers["X-XSRF-TOKEN"] = token;
    headers["Content-Type"] = "application/json;charset=UTF-8";
    body = JSON.stringify(request.body);
  }

  const timeoutMs = typeof request.timeoutMs === "number" ? Math.min(Math.max(request.timeoutMs, 1000), MAX_TIMEOUT_MS) : DEFAULT_TIMEOUT_MS;
  let res: Response;
  try {
    res = await fetch(url, { method, headers, body, credentials: "include", signal: AbortSignal.timeout(timeoutMs) });
  } catch (err) {
    if ((err as Error)?.name === "TimeoutError") throw new BridgeError("TIMEOUT", `Onshape didn't answer within ${Math.round(timeoutMs / 1000)} s`);
    throw new BridgeError("NETWORK", `Could not reach Onshape: ${(err as Error)?.message || err}`);
  }
  // Exports redirect to a regional host: it must still be Onshape. (fetch has
  // already followed the redirect with the cookies by now; acceptable, since
  // only Onshape's own allow-listed paths are requested and Onshape only
  // redirects to its own hosts. A foreign host's reply is never handed over.)
  if (!isOnshapeResponseUrl(res.url)) throw new BridgeError("NOT_ALLOWED", "Onshape redirected somewhere else");
  const retryAfter = Number(res.headers.get("Retry-After")) || undefined;
  return {
    status: res.status,
    contentType: res.headers.get("Content-Type") ?? "",
    ...(retryAfter ? { retryAfter } : {}),
    body: await res.arrayBuffer(),
  };
}
