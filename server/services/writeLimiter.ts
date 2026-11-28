/**
 * A per-IP limit on writes (security review H2), so a script with the public
 * client secret can't fill the database in minutes. Two token buckets per IP,
 * in memory (a restart refills them):
 * - writes: 3000, refilled 5 per second. A big real publish (about 300
 *   parts: their saves, up to 3 file uploads each, the BOM saves and
 *   telemetry) is about 1300 writes, well inside one bucket.
 * - JSON bytes: 30 MB, refilled 30 KB per second. That publish sends about
 *   2 MB of JSON. (File uploads go to Drive, not the database: not counted.)
 * Over either: 429 TOO_MANY_REQUESTS with Retry-After.
 */
import type { NextFunction, Request, Response } from "express";
import { clientIP } from "../auth";

const WRITES = { capacity: 3000, perSecond: 5 };
const BYTES = { capacity: 30 * 1024 * 1024, perSecond: 30 * 1024 };
const MAX_IPS = 5000;

interface Bucket { writes: number; bytes: number; at: number }
const buckets = new Map<string, Bucket>();

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
/** Read-only POSTs (batch lookups): not writes. */
const READ_POSTS = new Set(["/db/bom/ids", "/db/part/ids"]);

function bucketOf(ip: string, now: number): Bucket {
    let bucket = buckets.get(ip);
    if (!bucket) {
        if (buckets.size >= MAX_IPS) buckets.delete(buckets.keys().next().value!);
        bucket = { writes: WRITES.capacity, bytes: BYTES.capacity, at: now };
        buckets.set(ip, bucket);
    }
    const seconds = (now - bucket.at) / 1000;
    bucket.writes = Math.min(WRITES.capacity, bucket.writes + seconds * WRITES.perSecond);
    bucket.bytes = Math.min(BYTES.capacity, bucket.bytes + seconds * BYTES.perSecond);
    bucket.at = now;
    return bucket;
}

/** Mounted on /api, before the body is read: counts writes and their JSON bytes per IP. */
export function limitWrites(req: Request, res: Response, next: NextFunction) {
    if (!WRITE_METHODS.has(req.method) || READ_POSTS.has(req.path.replace(/\/+$/, ""))) return next();
    const now = Date.now();
    const bucket = bucketOf(clientIP(req), now);
    const isJSON = (req.get("Content-Type") ?? "").includes("json");
    const bytes = isJSON ? Number(req.get("Content-Length")) || 0 : 0;
    if (bucket.writes < 1 || bucket.bytes < bytes) {
        const wait = Math.ceil(Math.max(
            bucket.writes < 1 ? (1 - bucket.writes) / WRITES.perSecond : 0,
            bucket.bytes < bytes ? (bytes - bucket.bytes) / BYTES.perSecond : 0,
        ));
        res.setHeader("Retry-After", String(Math.max(1, wait)));
        console.warn(`>>> [WRITE LIMIT] ${req.method} ${req.originalUrl}: too many writes from one IP`);
        return res.status(429).json({ message: `Too many changes in a short time. Try again in ${Math.max(1, wait)} s.` });
    }
    bucket.writes -= 1;
    bucket.bytes -= bytes;
    return next();
}
