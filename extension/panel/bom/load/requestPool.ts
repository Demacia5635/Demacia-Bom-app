/**
 * How the panel sends its Onshape and database requests: at most N at a
 * time (createLimiter), each asked once per load (createCachedSources), and
 * stopped when the load is replaced or the panel closes (LOAD_CANCELLED).
 */
import type { ApiError } from "../../../../shared/util/api/ApiService";
import type { BomModel, PartModel } from "../../../../shared/util/misc/models";
import { getBomByOnshapeKey, getOnshapeBom, getPartByOnshapeKey, resolvePartRecords, type OnshapeKey } from "../api/bomApi";
import type { OnshapeBomTable } from "./onshapeBom";
import { configTag, configurationForServer, keyString, normalizeConfiguration, partRecordId } from "../models/onshapeKeys";
import { normalizeCatalogNumber } from "../rows/sameParts";
import { acceptsRecord, createPartResolver, type ResolveItem, type ResolvePart } from "./partResolver";
import { describePanelError, errorText } from "../../errors/panelError";

/** Runs a network request, possibly waiting for a free slot first. */
export type Limiter = <T>(request: () => Promise<T>) => Promise<T>;

/** Where the tree's Onshape and database data comes from. */
export interface TreeSources {
  /**
   * The assembly's Onshape BOM. Only the top assembly is fetched multi-level
   * (its item count is the load's progress total); a sub-assembly's own items
   * are all the walk reads, so its BOM is fetched single-level.
   * `configuration`: the instance's (instanceConfiguration), "" for the default.
   */
  onshapeBom(key: OnshapeKey, multiLevel?: boolean, configuration?: string): Promise<OnshapeBomTable>;
  dbBom(key: OnshapeKey, bomID: string): Promise<BomModel>;
  /**
   * A part's record: by its catalog number (a made part's identity), else by
   * its Onshape key. Rejects like a 404 when there is none (recordLookup).
   */
  dbPart(key: OnshapeKey, partID: string, catalogNumber?: string, configuration?: string): Promise<PartModel>;
}

/** A resolver whose old-server fallback is the lookup by key (404 = none). Its requests go through `limit`. */
function partResolver(limit: Limiter = (request) => request()): ResolvePart {
  return createPartResolver(
    (items) => limit(() => resolvePartRecords(items)),
    (item) =>
      limit(async () => {
        const [documentID, wvmType, wvmID, elementID, ...rest] = item.key.split("_");
        try {
          return await getPartByOnshapeKey({ documentID, wvmType, wvmID, elementID }, rest.join("_"));
        } catch (err) {
          if ((err as ApiError)?.statusCode === 404) return null;
          throw err;
        }
      })
  );
}

/** The record for one part through `resolve`, rejecting like a 404 when there is none. */
async function lookUpPart(resolve: ResolvePart, key: OnshapeKey, partID: string, catalogNumber?: string, configuration?: string): Promise<PartModel> {
  const number = normalizeCatalogNumber(catalogNumber);
  const config = configurationForServer(configuration);
  const item: ResolveItem = {
    key: partRecordId(key, partID, configuration),
    ...(number ? { catalogNumber: String(catalogNumber).trim() } : {}),
    ...(config ? { configuration: config } : {}),
  };
  const record = await resolve(item);
  // A configured part never takes the record its sizes used to share (acceptsRecord).
  if (!record || !acceptsRecord(record, item, (a, b) => !!normalizeCatalogNumber(a) && normalizeCatalogNumber(a) === normalizeCatalogNumber(b))) {
    throw { statusCode: 404, message: "Not saved" };
  }
  return record;
}

export const directSources: TreeSources = {
  onshapeBom: (key, multiLevel = false, configuration = "") => getOnshapeBom(key, multiLevel, configuration || undefined),
  dbBom: getBomByOnshapeKey,
  dbPart: (key, partID, catalogNumber, configuration) => lookUpPart(partResolver(), key, partID, catalogNumber, configuration),
};

/**
 * One item's database record, for loading the tree: null when it isn't saved
 * (404). When the server refuses the lookup itself (400, e.g. an Onshape ID it
 * doesn't accept), the item is still shown from Onshape, with `problem` saying
 * why its saved data is missing: one such item never empties the whole BOM.
 * Other errors (the server down...) still fail the load.
 */
export async function recordLookup<T>(request: Promise<T>): Promise<{ record: T | null; problem?: string }> {
  try {
    return { record: await request };
  } catch (err) {
    const e = err as ApiError;
    if (e?.statusCode === 404) return { record: null };
    if (e?.statusCode === 400) {
      console.warn("[load] database lookup refused:", e?.message);
      return { record: null, problem: errorText(describePanelError(err, "Looking up a saved record")) };
    }
    throw err;
  }
}

/**
 * Per-load cache in front of the network: each BOM / record is requested once
 * (at most `limit` requests at a time), and asking again returns the same
 * promise. Lets a parallel prefetch run ahead of the in-order tree walk.
 * A failed request is dropped from the cache, so asking again retries it.
 */
export function createCachedSources(limit: Limiter): TreeSources {
  const cache = new Map<string, Promise<unknown>>();
  // The load's part lookups go to the server together (partResolver.ts).
  const resolvePart = partResolver(limit);
  /** `limited`: wait for a free slot (the part lookups are limited per batch instead). */
  const once = <T,>(cacheKey: string, request: () => Promise<T>, limited = true): Promise<T> => {
    let p = cache.get(cacheKey) as Promise<T> | undefined;
    if (!p) {
      p = limited ? limit(request) : request();
      const pending = p;
      cache.set(cacheKey, pending);
      // Failures are handled by whoever awaits it. Forget a failed request so
      // the next ask retries instead of reusing the rejection for the whole load.
      pending.catch(() => {
        if (cache.get(cacheKey) === pending) cache.delete(cacheKey);
      });
    }
    return p;
  };
  return {
    onshapeBom: (key, multiLevel = false, configuration = "") =>
      once(`bom:${multiLevel ? "multi" : "single"}:${keyString(key)}${configTag(configuration)}`, () =>
        getOnshapeBom(key, multiLevel, configuration || undefined)
      ),
    dbBom: (key, bomID) => once(`dbBom:${keyString(key)}/${bomID}`, () => getBomByOnshapeKey(key, bomID)),
    dbPart: (key, partID, catalogNumber, configuration) =>
      once(
        `dbPart:${keyString(key)}/${partID}${configTag(normalizeConfiguration(configuration))}/${normalizeCatalogNumber(catalogNumber)}`,
        () => lookUpPart(resolvePart, key, partID, catalogNumber, configuration),
        false
      ),
  };
}

/** Thrown instead of starting a request for a load that was replaced (see createLimiter). */
export const LOAD_CANCELLED = { message: "This load was replaced by a newer one.", cancelled: true } as const;

/**
 * At most `max` requests at once; the rest wait their turn. Applied to single
 * network calls (never to work that itself waits on other requests), so it
 * can't deadlock. Once `isCancelled()` is true, requests still waiting are
 * refused (LOAD_CANCELLED) instead of being sent.
 */
export function createLimiter(max: number, isCancelled?: () => boolean): Limiter {
  let active = 0;
  const waiting: (() => void)[] = [];
  return async (request) => {
    // Take a free slot, or wait until a finishing request hands its slot over.
    if (active >= max) await new Promise<void>((resolve) => waiting.push(resolve));
    else active += 1;
    try {
      if (isCancelled?.()) throw LOAD_CANCELLED;
      return await request();
    } finally {
      const next = waiting.shift();
      if (next) next(); // the slot passes straight to the next request
      else active -= 1;
    }
  };
}
