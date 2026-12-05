/**
 * Finding a part's database record (the user's rule, 2026-12-05): a made part
 * IS its catalog number, the Onshape key is only a bonus. The server's
 * POST /db/part/resolve answers, for each item, the record with that catalog
 * number, else the one saved under that Onshape key (its id, or its current
 * onshapeID). Parts without a number (bought items, or not numbered yet) are
 * found by key, as before.
 *
 * The lookups of one load are sent together (at most RESOLVE_BATCH per
 * request). An older server without the route (404) gets the old lookup by
 * key, one per part. So does a batch the server refuses (400, e.g. one bad
 * key): one part's lookup fails, not the whole batch's.
 */
import type { PartModel } from "../../../../shared/util/misc/models";

/** The server's most items per resolve request. */
export const RESOLVE_BATCH = 500;

export interface ResolveItem {
  /** The Onshape key as a record id: `${documentID}_${wvmType}_${wvmID}_${elementID}_${partID}`. */
  key: string;
  catalogNumber?: string;
}

export interface ResolveReply {
  results: { record: PartModel | null; matchedBy?: string | null }[];
}

/** One lookup: the record, or null when there is none. */
export type ResolvePart = (item: ResolveItem) => Promise<PartModel | null>;

const statusOf = (err: unknown) => (err as { statusCode?: number } | null)?.statusCode;

/**
 * A resolver for one load: lookups asked in the same tick go in one request.
 * `post` sends a batch; `byKey` is the old single lookup by key (null = 404).
 */
export function createPartResolver(
  post: (items: ResolveItem[]) => Promise<ResolveReply>,
  byKey: (item: ResolveItem) => Promise<PartModel | null>
): ResolvePart {
  let queue: { item: ResolveItem; resolve: (r: PartModel | null) => void; reject: (e: unknown) => void }[] = [];
  let scheduled = false;
  /** The server has no resolve route: every lookup goes by key. */
  let oldServer = false;

  const send = async (batch: typeof queue) => {
    if (oldServer) {
      batch.forEach((q) => byKey(q.item).then(q.resolve, q.reject));
      return;
    }
    try {
      const reply = await post(batch.map((q) => q.item));
      batch.forEach((q, i) => q.resolve(reply?.results?.[i]?.record ?? null));
    } catch (err) {
      const status = statusOf(err);
      if (status === 404 || status === 400) {
        if (status === 404) oldServer = true;
        batch.forEach((q) => byKey(q.item).then(q.resolve, q.reject));
      } else {
        batch.forEach((q) => q.reject(err));
      }
    }
  };

  const flush = () => {
    scheduled = false;
    const all = queue;
    queue = [];
    for (let i = 0; i < all.length; i += RESOLVE_BATCH) void send(all.slice(i, i + RESOLVE_BATCH));
  };

  return (item) =>
    new Promise<PartModel | null>((resolve, reject) => {
      queue.push({ item, resolve, reject });
      if (queue.length >= RESOLVE_BATCH) flush();
      else if (!scheduled) {
        scheduled = true;
        setTimeout(flush, 0);
      }
    });
}
