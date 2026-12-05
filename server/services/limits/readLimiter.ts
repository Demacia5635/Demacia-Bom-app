/**
 * A per-IP limit on database reads without a session (security review L8).
 * Reads are open to anyone with the public client secret, and a few return a
 * lot: the whole parts, BOM or work-order list (`/all` without paging), a
 * BOM tree (up to 2000 BOMs), or the work-order summary (every order and
 * its BOMs).
 * Hammering them would load the free Render instance and Atlas. One token
 * bucket per IP, in memory: 1200, refilled 20 per second. An ordinary read
 * costs 1; a whole list (`/all` without limit, after or q, whatever other
 * parameters it has: listAll then returns everything), a BOM tree or the
 * work-order summary costs 20, so a
 * script gets about 60 of those at once and then one a second. POST
 * /part/resolve costs by its size: 1 + one per 25 items (21 for the most, 500,
 * about what a whole list costs). A real page or publish uses far less. Signed-in requests aren't limited. Over it: 429 with
 * Retry-After.
 */
import type { NextFunction, Request, Response } from "express";
import { limitKey } from "../../middleware/auth";

export const READS = { capacity: 1200, perSecond: 20 };
export const HEAVY_READ_COST = 20;
const MAX_IPS = 5000;
/** Read-only POSTs (batch lookups by indexed id): 1 each. */
const READ_POSTS = new Set(["/bom/ids", "/part/ids"]);
/** POST /part/resolve: 1, plus 1 per this many items. */
export const RESOLVE_ITEMS_PER_READ = 25;

const buckets = new Map<string, { reads: number; at: number }>();

function bucketOf(ip: string, now: number) {
    let bucket = buckets.get(ip);
    if (!bucket) {
        if (buckets.size >= MAX_IPS) buckets.delete(buckets.keys().next().value!);
        bucket = { reads: READS.capacity, at: now };
        buckets.set(ip, bucket);
    }
    bucket.reads = Math.min(READS.capacity, bucket.reads + ((now - bucket.at) / 1000) * READS.perSecond);
    bucket.at = now;
    return bucket;
}

/** What a read costs; 0 when it isn't a read. Paths are relative to /api/db. The body is parsed by then. */
export function readCost(method: string, path: string, query: Record<string, unknown>, body?: unknown): number {
    // Express matches routes in any case (/PART/ALL is /part/all): compare in lower case.
    const p = path.replace(/\/+$/, "").toLowerCase();
    if (method === "POST" && p === "/part/resolve") {
        const items = (body as { items?: unknown } | null | undefined)?.items;
        // A bad body is refused (400) by the route; it still costs the most it could.
        const count = Array.isArray(items) ? Math.min(items.length, 500) : 500;
        return 1 + Math.ceil(count / RESOLVE_ITEMS_PER_READ);
    }
    if (method === "POST") return READ_POSTS.has(p) ? 1 : 0;
    if (method !== "GET" && method !== "HEAD") return 0;
    // listAll pages only with limit, after or q; anything else gets the whole collection.
    const paged = ["limit", "after", "q"].some((key) => query[key] !== undefined);
    if (/^\/(bom|part|workorder)\/all$/.test(p) && !paged) return HEAVY_READ_COST;
    if (p.startsWith("/bom/tree/") || p === "/workorder/summary") return HEAVY_READ_COST;
    return 1;
}

/** Mounted on /api/db after the session is read. */
export function limitReads(req: Request, res: Response, next: NextFunction) {
    if (res.locals.user) return next();
    const cost = readCost(req.method, req.path, req.query as Record<string, unknown>, req.body);
    if (!cost) return next();
    const bucket = bucketOf(limitKey(req), Date.now());
    if (bucket.reads < cost) {
        const wait = Math.max(1, Math.ceil((cost - bucket.reads) / READS.perSecond));
        res.setHeader("Retry-After", String(wait));
        console.warn(`>>> [READ LIMIT] ${req.method} ${req.originalUrl}: too many reads from one IP`);
        return res.status(429).json({ message: `Too many requests in a short time. Try again in ${wait} s.` });
    }
    bucket.reads -= cost;
    return next();
}
