/**
 * Saved copy of each resolved assembly tree, so reopening an assembly shows
 * its last tree at once while BomPage reloads the fresh one in the
 * background.
 *
 * Stored in localStorage (per browser; the Chrome extension and the web app
 * each have their own). Every access is wrapped: storage can be unavailable or
 * full, and the page must work without it. Only the most recent MAX_ENTRIES
 * trees are kept.
 */
import type AssemblyBomRow from "../models/assemblyBomRow";
import type { BomModel } from "../../../../shared/util/misc/models";
import type { OnshapeKey } from "../api/bomApi";
import { keyString, normalizeConfiguration, partRecordId } from "../models/onshapeKeys";
import { changedFields, type FieldValues } from "../rows/rowRules";
import { markMirroredBought } from "../rows/mirrorCopies";
import { markVendorPurchased } from "../rows/vendorPurchased";
import type { PartType } from "../rows/partType";
import { counted } from "../../i18n/texts";
import { tLoad } from "../../i18n/texts/load";

/** Bump when the stored shape changes, so old copies are ignored. */
// 2: saved-image addresses gained the /api prefix.
// 3: rows from Onshape (+ pending edits, saved file IDs); root keeps description/part number.
// 4: assembly images are live renders instead of Onshape's stored thumbnails.
// 5: rows track baseline/loaded values for change marking.
// 6: rows carry isStandardContent.
// 7: Standard Content rows: engineer "Standard Part", no files or Onshape link.
// 8: parts carry wantStl / wantParasolid and the saved files' model version.
// 9: rows carry dbUpdatedAt (Publish BOM's check for newer publishes).
// 10: vendor parts and sub-assemblies are always marked standard.
// 11: parts modeled several times in one Part Studio are one row with its copies (copies, copyGroup, keepSeparate).
// 12: parts are combined by catalog number only when the user says so; no copyGroup / keepSeparate.
// 13: Part type (#44) replaces the standard mark (partType, partTypeSaved); no description edits.
//     A version-12 copy is migrated (migrateFrom12), so its unpublished edits are kept.
// 14: items with a vendor are Purchased (markVendorPurchased, the user's rule 2026-12-22).
//     A version-13 copy gets the mark; a Part type already changed in it is kept.
// 15: each size of a configured part is its own item (partRecordId adds the configuration's tag).
//     Older copies are migrated (migrateTo15), keeping their unpublished edits.
// 16: Onshape's base64 configuration is decoded before its tag is made, so those ids changed;
//     a version-15 copy is migrated the same way (migrateTo15 gives each its current id).
// 17: unpadded, URL-safe and UTF-8 base64 configurations are decoded too (their ids changed);
//     a version-15 or 16 copy is migrated the same way.
const VERSION = 17;
const PREFIX = "demacia-bom-tree:";
const INDEX_KEY = "demacia-bom-tree-index";
const MAX_ENTRIES = 20;

interface CachedTree {
  v: number;
  savedAt: number;
  rows: AssemblyBomRow[];
  rootBomDB: BomModel | null;
  /** Just what the page reads from the root Onshape BOM. */
  rootBom: { id: string; name: string; description?: string; partNumber?: string } | null;
}

export function treeCacheKey(k: OnshapeKey): string {
  return `${PREFIX}${keyString(k)}`;
}

function readIndex(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(INDEX_KEY) || "{}") || {};
  } catch {
    return {};
  }
}

function writeIndex(index: Record<string, number>): void {
  try {
    localStorage.setItem(INDEX_KEY, JSON.stringify(index));
  } catch {
    /* ignore */
  }
}

function remove(key: string, index: Record<string, number>): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
  delete index[key];
}

export function readTreeCache(key: string): CachedTree | null {
  flushPendingWrite(key); // a write still waiting must not be read as stale
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CachedTree;
    if (!Array.isArray(parsed?.rows)) return null;
    // Then mirrored copies whose old tick was saved: Standard, as a fresh load makes them.
    if (parsed.v === 12) return { ...parsed, v: VERSION, rows: markMirroredBought(markVendorPurchased(parsed.rows.map(migrateFrom12))).map(migrateTo15) };
    if (parsed.v === 13) return { ...parsed, v: VERSION, rows: markVendorPurchased(parsed.rows).map(migrateTo15) };
    if (parsed.v === 14 || parsed.v === 15 || parsed.v === 16) return { ...parsed, v: VERSION, rows: parsed.rows.map(migrateTo15) };
    return parsed.v === VERSION ? parsed : null;
  } catch {
    return null;
  }
}

/**
 * A row saved by the panel before Part type (#44, cache version 12), as this
 * version would have it, keeping the user's unpublished edits:
 * - the Standard tick becomes a Part type: where the user changed it,
 *   ticked is Purchased (the hand-picked kind) and unticked Regular.
 *   Otherwise it's what a fresh load gives a record with no type saved
 *   (partTypeOf, the user's rule of 2026-12-21): Standard for Onshape
 *   Standard Content, Purchased for a saved tick, else Regular; and a
 *   mirrored copy's mark on load is Standard again (partTypeFromMirror);
 *   then readTreeCache marks vendor items Purchased (markVendorPurchased);
 * - the description is no longer edited: its edit is dropped.
 */
export function migrateFrom12(old: AssemblyBomRow): AssemblyBomRow {
  type Old = AssemblyBomRow & { markedStandard?: unknown; markedStandardFromMirror?: unknown };
  const { markedStandard, markedStandardFromMirror, ...rest } = old as Old;
  /** A saved state's type: as partTypeOf reads a record with no type, Standard Content always Standard. */
  const savedType = (tick: unknown): PartType => (old.isStandardContent ? "standard" : tick ? "purchased" : "regular");
  const values = (v: FieldValues | undefined) => {
    if (!v) return v;
    const { markedStandard: tick, description: _description, ...kept } = v as FieldValues & { markedStandard?: unknown; description?: unknown };
    return { ...kept, partType: savedType(tick) } as FieldValues;
  };
  const loadedTick = !!(old.loaded as Record<string, unknown> | undefined)?.markedStandard;
  const fromMirror = !old.isStandardContent && !!markedStandardFromMirror && !!markedStandard;
  const userChanged = !old.isStandardContent && !markedStandardFromMirror && !!markedStandard !== loadedTick;
  const partType: PartType = userChanged ? (markedStandard ? "purchased" : "regular") : fromMirror ? "standard" : savedType(loadedTick);
  const row = {
    ...rest,
    partType,
    ...(fromMirror ? { partTypeFromMirror: true } : {}),
    loaded: values(old.loaded),
    baseline: values(old.baseline),
  } as AssemblyBomRow;
  return { ...row, modified: changedFields(row, row.baseline ?? row.loaded) };
}

/**
 * A row saved before configured parts had their own records (cache version
 * 14 and older), or before their configuration was decoded (15), as this
 * version would have it: a configured part's row gets its size's current id
 * (partRecordId). The record it showed may be another's (the one every size
 * shared, or one saved under the undecoded id), so it's no longer linked: the row is "not saved yet" with no saved
 * files (Publish creates its own record and never deletes the shared one's
 * files). Its unpublished edits are kept. Other rows are unchanged.
 */
export function migrateTo15(row: AssemblyBomRow): AssemblyBomRow {
  if (row.isAssembly || !normalizeConfiguration(row.configuration)) return row;
  const id = partRecordId(row, row.entityID, row.configuration);
  if (row.id === id) return row;
  const { recordId: _shared, recordKey: _key, dbUpdatedAt: _stamp, ...rest } = row;
  return { ...rest, id, source: "onshape-only", saved: {} } as AssemblyBomRow;
}

/** `savedAt`: when the tree was loaded from Onshape (defaults to now). */
export function writeTreeCache(key: string, data: Omit<CachedTree, "v" | "savedAt">, savedAt: number = Date.now()): void {
  cancelPendingWrite(key); // this newer write replaces one still waiting
  const entry: CachedTree = { v: VERSION, savedAt, ...data };
  const json = JSON.stringify(entry);
  const index = readIndex();

  const trySet = () => {
    try {
      localStorage.setItem(key, json);
      return true;
    } catch {
      return false;
    }
  };

  let saved = trySet();
  if (!saved) {
    // Probably full: drop the oldest other saved trees, one at a time, until
    // this one fits (rather than every other tree at once).
    const oldestFirst = Object.entries(index)
      .filter(([other]) => other !== key)
      .sort((a, b) => a[1] - b[1]);
    for (const [other] of oldestFirst) {
      remove(other, index);
      if ((saved = trySet())) break;
    }
    // Otherwise it's too big to store; the page works without it.
  }

  if (saved) index[key] = entry.savedAt;
  else delete index[key];

  // Keep only the most recent trees.
  const byAge = Object.entries(index).sort((a, b) => b[1] - a[1]);
  for (const [oldKey] of byAge.slice(MAX_ENTRIES)) remove(oldKey, index);
  writeIndex(index);
}

/** How long writeTreeCacheSoon waits for more changes before writing. */
const WRITE_DELAY_MS = 500;

interface PendingWrite {
  timer: ReturnType<typeof setTimeout>;
  write: () => void;
}
const pendingWrites = new Map<string, PendingWrite>();

function cancelPendingWrite(key: string): void {
  const pending = pendingWrites.get(key);
  if (!pending) return;
  clearTimeout(pending.timer);
  pendingWrites.delete(key);
}

function flushPendingWrite(key: string): void {
  const pending = pendingWrites.get(key);
  if (pending) pending.write(); // write() removes it from pendingWrites
}

/** Writes every tree still waiting (e.g. when the panel closes). */
function flushTreeCacheWrites(): void {
  for (const key of Array.from(pendingWrites.keys())) flushPendingWrite(key);
}

/**
 * Like writeTreeCache, but waits until edits pause: typing or expanding rows
 * quickly writes the (possibly large) tree once instead of on every change.
 * The latest data wins; pending writes are flushed when the page is hidden or
 * closed, so edits still survive closing the panel.
 */
export function writeTreeCacheSoon(key: string, data: Omit<CachedTree, "v" | "savedAt">, savedAt: number = Date.now()): void {
  cancelPendingWrite(key);
  const write = () => {
    cancelPendingWrite(key);
    writeTreeCache(key, data, savedAt);
  };
  pendingWrites.set(key, { timer: setTimeout(write, WRITE_DELAY_MS), write });
}

if (typeof addEventListener === "function") {
  addEventListener("pagehide", flushTreeCacheWrites);
  addEventListener("visibilitychange", () => {
    if (typeof document !== "undefined" && document.visibilityState === "hidden") flushTreeCacheWrites();
  });
}

/** "just now", "5 min ago", "3 h ago", "2 days ago". */
export function describeAge(savedAt: number, now: number = Date.now()): string {
  const minutes = Math.round((now - savedAt) / 60000);
  if (minutes < 1) return tLoad("justNow");
  if (minutes < 60) return tLoad("minutesAgo", { n: minutes });
  const hours = Math.round(minutes / 60);
  if (hours < 24) return tLoad("hoursAgo", { n: hours });
  const days = Math.round(hours / 24);
  return counted(tLoad, days, "dayAgo", "daysAgo");
}
