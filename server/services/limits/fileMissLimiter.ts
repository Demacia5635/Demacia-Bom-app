/**
 * The public file route (GET /api/drive/file/id/:id) and IDs it doesn't know
 * (security review M2). Each unknown ID costs one or more Drive requests, so a
 * script trying made-up IDs could use up the team's Drive quota. Each IP has a
 * bucket of 120 such misses, refilled one every 5 seconds (720 an hour). A
 * BOM page with a few deleted images uses a handful; answers already known
 * (cached) cost nothing. Once the bucket is empty, IDs the server doesn't
 * already know answer 429 with Retry-After; known files are still served.
 */
import type { Request } from "express";
import { limitKey } from "../../middleware/auth";

export const MISS_CAPACITY = 120;
const MISS_REFILL_PER_SECOND = 1 / 5;
const MAX_IPS = 5000;

interface Bucket { misses: number; at: number }
const buckets = new Map<string, Bucket>();

function bucketOf(ip: string, now: number): Bucket {
    let bucket = buckets.get(ip);
    if (!bucket) {
        if (buckets.size >= MAX_IPS) buckets.delete(buckets.keys().next().value!);
        bucket = { misses: MISS_CAPACITY, at: now };
        buckets.set(ip, bucket);
    }
    bucket.misses = Math.min(MISS_CAPACITY, bucket.misses + ((now - bucket.at) / 1000) * MISS_REFILL_PER_SECOND);
    bucket.at = now;
    return bucket;
}

/** Seconds until this IP may look up an unknown ID again; 0 when it may now. */
export function missWaitSeconds(req: Request, now = Date.now()): number {
    const bucket = bucketOf(limitKey(req), now);
    return bucket.misses >= 1 ? 0 : Math.ceil((1 - bucket.misses) / MISS_REFILL_PER_SECOND);
}

/** An ID that cost Drive requests and wasn't a team file. */
export function chargeMiss(req: Request, now = Date.now()): void {
    const bucket = bucketOf(limitKey(req), now);
    bucket.misses = Math.max(0, bucket.misses - 1);
}
