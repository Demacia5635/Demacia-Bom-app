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
 * The JSON bytes are charged from Content-Length before the body is read,
 * and corrected by chargeJsonBody once it is: a chunked body has no
 * Content-Length and used to count as 0 (security review H2).
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { NextFunction, Request, Response } from "express";
import { limitKey } from "../../middleware/auth";

const WRITES = { capacity: 3000, perSecond: 5 };
const BYTES = { capacity: 30 * 1024 * 1024, perSecond: 30 * 1024 };
const MAX_IPS = 5000;

interface Bucket { writes: number; bytes: number; at: number }
const buckets = new Map<string, Bucket>();

const WRITE_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);
/** Read-only POSTs (batch lookups): not writes. */
const READ_POSTS = new Set(["/db/bom/ids", "/db/part/ids", "/db/part/resolve", "/db/part/usedIn"]);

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
    const bucket = bucketOf(limitKey(req), now);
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
    res.locals.chargedJsonBytes = bytes;
    return next();
}

/**
 * express.json's verify hook: charges the bytes actually read beyond what
 * Content-Length announced (all of them for a chunked body). Over the budget:
 * 429, and the body is never used.
 */
export function chargeJsonBody(req: IncomingMessage, res: ServerResponse, body: Buffer): void {
    const request = req as Request;
    const response = res as Response;
    // Mounted at the app root (not /api, as limitWrites is): the path starts with /api.
    const path = request.path.replace(/^\/api(?=\/)/, "").replace(/\/+$/, "");
    if (!WRITE_METHODS.has(request.method) || READ_POSTS.has(path)) return;
    const extra = body.length - (Number(response.locals?.chargedJsonBytes) || 0);
    if (extra <= 0) return;
    const bucket = bucketOf(limitKey(request), Date.now());
    if (bucket.bytes < extra) {
        const wait = Math.max(1, Math.ceil((extra - bucket.bytes) / BYTES.perSecond));
        response.setHeader("Retry-After", String(wait));
        console.warn(`>>> [WRITE LIMIT] ${request.method} ${request.originalUrl}: body of ${body.length} bytes over the budget (no or wrong Content-Length)`);
        throw Object.assign(new Error(`Too many changes in a short time. Try again in ${wait} s.`), { status: 429, expose: true });
    }
    bucket.bytes -= extra;
}
