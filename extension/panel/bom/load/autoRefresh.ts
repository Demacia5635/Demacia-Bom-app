/**
 * Opening an assembly shows its saved copy without asking Onshape. The
 * user's rule (2026-12-24): when the assembly hasn't been published for 3
 * days (or never was), opening it runs Refresh BOM by itself, keeping the
 * unpublished edits as a Refresh does.
 */
import type { BomModel } from "../../../../shared/util/misc/models";

/** How long after its last publish an assembly's saved copy is still opened as is. */
export const AUTO_REFRESH_AFTER_MS = 3 * 24 * 60 * 60 * 1000;

/**
 * Whether opening the assembly from its saved copy should refresh it from
 * Onshape: never published, its publish time unknown, or more than 3 days
 * ago. `rootBomDB` is the saved copy's record of it (a newer publish by
 * someone else only makes this refresh sooner, never later). Its
 * publishedAt (set by Publish BOM only) is used; a BOM not published since
 * the server started keeping it has only updatedAt (any save, the website's too).
 */
export function needsAutoRefresh(rootBomDB: (Pick<BomModel, "updatedAt"> & { publishedAt?: string }) | null | undefined, now: number = Date.now()): boolean {
  if (!rootBomDB) return true;
  const at = Date.parse(String(rootBomDB.publishedAt || rootBomDB.updatedAt || ""));
  if (!Number.isFinite(at)) return true;
  return now - at > AUTO_REFRESH_AFTER_MS;
}
