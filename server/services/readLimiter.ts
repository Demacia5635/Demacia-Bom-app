/**
 * A per-IP limit on database reads without a session (security review L8).
 * Reads are open to anyone with the public client secret, and a few return a
 * lot: the whole parts or BOM list (`/all`), or a BOM tree (up to 2000 BOMs).
 * Hammering them would load the free Render instance and Atlas. One token
 * bucket per IP, in memory: 1200, refilled 20 per second. An ordinary read
 * costs 1; a whole list (`/all` with no filter) or a BOM tree costs 20, so a
 * script gets about 60 of those at once and then one a second. A real page or
 * publish uses far less. Signed-in requests aren't limited. Over it: 429 with
 * Retry-After.
 */
import type { NextFunction, Request, Response } from "express";
import { clientIP } from "../auth";

export const READS = { capacity: 1200, perSecond: 20 };
export const HEAVY_READ_COST = 20;
const MAX_IPS = 5000;
/** Read-only POSTs (batch lookups). */
const READ_POSTS = new Set(["/bom/ids", "/part/ids"]);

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

/** What a read costs; 0 when it isn't a read. Paths are relative to /api/db. */
export function readCost(method: string, path: string, query: Record<string, unknown>): number {
    const p = path.replace(/\/+$/, "");
    if (method === "POST") return READ_POSTS.has(p) ? 1 : 0;
    if (method !== "GET" && method !== "HEAD") return 0;
    if (/^\/(bom|part|workOrder)\/all$/.test(p) && Object.keys(query).length === 0) return HEAVY_READ_COST;
    if (p.startsWith("/bom/tree/")) return HEAVY_READ_COST;
    return 1;
}

/** Mounted on /api/db after the session is read. */
export function limitReads(req: Request, res: Response, next: NextFunction) {
    if (res.locals.user) return next();
    const cost = readCost(req.method, req.path, req.query as Record<string, unknown>);
    if (!cost) return next();
    const bucket = bucketOf(clientIP(req), Date.now());
    if (bucket.reads < cost) {
        const wait = Math.max(1, Math.ceil((cost - bucket.reads) / READS.perSecond));
        res.setHeader("Retry-After", String(wait));
        console.warn(`>>> [READ LIMIT] ${req.method} ${req.originalUrl}: too many reads from one IP`);
        return res.status(429).json({ message: `Too many requests in a short time. Try again in ${wait} s.` });
    }
    bucket.reads -= cost;
    return next();
}
