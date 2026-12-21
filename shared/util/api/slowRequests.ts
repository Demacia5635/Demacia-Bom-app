/**
 * Tells the user what they're waiting for when a request takes more than a
 * few seconds ("Loading parts from the server... 7 s"), including the free
 * Render server waking up. Install once per app with installRequestTracking();
 * render <SlowRequestNotice /> (SlowRequestNotice.tsx) once.
 *
 * It wraps window.fetch, so every request is covered without changing each
 * call site. Requests the user isn't waiting on (table images, telemetry) are
 * ignored.
 */
import { strings } from "./api.strings";

const { t } = strings;

type Target = "server" | "onshape";

export interface PendingRequest {
  target: Target;
  label: string;
  startedAt: number;
  /** "GET" (loading) or a save. */
  method: string;
}

const pending = new Map<number, PendingRequest>();
let nextId = 1;
let installed = false;

/** What a request is, for the user; null for requests nobody is waiting on. */
function describe(url: string, method: string): PendingRequest | null {
  let u: URL;
  try {
    u = new URL(url, window.location.href);
  } catch {
    return null;
  }
  const path = u.pathname;
  const now = Date.now();

  if (/(^|\.)onshape\.com$/.test(u.hostname)) {
    if (/\/shadedviews|\/thumbnails\//.test(path)) return null; // images show their own "Loading..."
    let label = t("onshape");
    if (/\/bom(\/|$)/.test(path)) label = t("onshapeBom");
    else if (/\/stl$/.test(path)) label = t("onshapeStl");
    else if (/\/parasolid$/.test(path)) label = t("onshapeParasolid");
    else if (/\/metadata\//.test(path)) label = method === "GET" ? t("onshapeReadProps") : t("onshapeSaveProps");
    else if (/\/users\/sessioninfo/.test(path)) label = t("onshapeSignIn");
    return { target: "onshape", label, startedAt: now, method };
  }

  if (!path.startsWith("/api/")) return null;
  if (path.startsWith("/api/telemetry")) return null; // background, nobody waits on it
  if (method === "GET" && path.startsWith("/api/drive/file/id/")) return null; // images
  let label = t("server");
  if (path.startsWith("/api/drive/file/")) label = method === "DELETE" ? t("driveRemove") : t("driveUpload");
  else if (path.startsWith("/api/db/part")) label = method === "GET" ? t("partsLoad") : t("partSave");
  else if (path.startsWith("/api/db/bom")) label = method === "GET" ? t("bomsLoad") : t("bomSave");
  else if (path.startsWith("/api/db/workOrder")) label = method === "GET" ? t("workOrdersLoad") : t("workOrderSave");
  return { target: "server", label, startedAt: now, method };
}

/** Wraps window.fetch once so every request is tracked. */
export function installRequestTracking(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  const original = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const method = (init?.method || (input instanceof Request ? input.method : "GET")).toUpperCase();
    const info = init?.keepalive ? null : describe(url, method);
    if (!info) return original(input, init);
    const id = nextId++;
    pending.set(id, info);
    return original(input, init).finally(() => pending.delete(id));
  };
}

/** The tracked requests still running (read by SlowRequestNotice). */
export function pendingRequests(): PendingRequest[] {
  return [...pending.values()];
}
