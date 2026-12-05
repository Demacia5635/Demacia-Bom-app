/**
 * What "the server is down" means, shared by the website's "being updated"
 * screen (util/serverStatus.ts) and the extension panel's banner
 * (extension/panelServerStatus.ts). No side effects: each installs its own
 * ApiService server hooks.
 */
import type { ServerTrouble } from "./ApiService";
import { BACKEND_HOST } from "../../../src/util/backendHost";

export type ServerDown = "updating" | "waking" | "database" | "siteUpdated";

const PROBE_TIMEOUT_MS = 5000;

/** The message for a kind of trouble. */
export function downKind(trouble: ServerTrouble, answeredBefore: boolean): ServerDown {
  if (trouble === "DEPLOYING") return "updating";
  if (trouble === "STARTING") return "waking";
  if (trouble === "DB_UNAVAILABLE") return "database";
  return answeredBefore ? "updating" : "waking";
}

/** GET /api's state as a message, null when it's ready. */
export function downFromState(state: unknown, database: unknown): ServerDown | null {
  if (state === "stopping") return "updating";
  if (state === "starting") return "waking";
  if (database === "disconnected") return "database";
  return null;
}

/** GET /api (public, no secret): the server's state, or "no answer" within 5 s. */
export async function probeServer(): Promise<{ down: ServerDown | null } | "no-answer"> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PROBE_TIMEOUT_MS);
  try {
    const res = await fetch(`${BACKEND_HOST}/api`, { signal: controller.signal, cache: "no-store" });
    const body = (await res.json().catch(() => null)) as { state?: string; database?: string } | null;
    if (!res.ok || !body) return "no-answer";
    return { down: downFromState(body.state, body.database) };
  } catch {
    return "no-answer";
  } finally {
    clearTimeout(timer);
  }
}
