/**
 * STL / Parasolid (any non-image) downloads on the public file route
 * (security review M2). Images are cached in memory and small; other files
 * are fetched whole from Drive on every request and held in memory while
 * sent, so a script repeating them would use the server's memory and
 * Render's monthly bandwidth. Per IP, in memory, two buckets refilled over a
 * day: 1,000 files and 1 GB. The team's files are small (STL up to about
 * 1.4 MB, Parasolid about 0.3 MB on 2026-12-03), so a member downloading
 * every file of a 300-part BOM for printing (about 600 files, a few hundred
 * MB at most) fits, even with the whole team behind one school address.
 * Over it: 429 with Retry-After. The files stay public.
 */
import type { Request } from "express";
import { limitKey } from "../../middleware/auth";

export const DOWNLOAD_FILES = { capacity: 1000, perSecond: 1000 / 86_400 };
export const DOWNLOAD_BYTES = { capacity: 1024 ** 3, perSecond: 1024 ** 3 / 86_400 };
const MAX_IPS = 5000;

interface Bucket { files: number; bytes: number; at: number }
const buckets = new Map<string, Bucket>();

function bucketOf(ip: string, now: number): Bucket {
    let bucket = buckets.get(ip);
    if (!bucket) {
        if (buckets.size >= MAX_IPS) buckets.delete(buckets.keys().next().value!);
        bucket = { files: DOWNLOAD_FILES.capacity, bytes: DOWNLOAD_BYTES.capacity, at: now };
        buckets.set(ip, bucket);
    }
    const seconds = (now - bucket.at) / 1000;
    bucket.files = Math.min(DOWNLOAD_FILES.capacity, bucket.files + seconds * DOWNLOAD_FILES.perSecond);
    bucket.bytes = Math.min(DOWNLOAD_BYTES.capacity, bucket.bytes + seconds * DOWNLOAD_BYTES.perSecond);
    bucket.at = now;
    return bucket;
}

/**
 * Takes one download of `bytes` from this IP's budget. Returns 0 when it was
 * taken, or the seconds to wait (nothing taken) when the budget is used up.
 */
export function takeDownload(req: Request, bytes: number, now = Date.now()): number {
    const bucket = bucketOf(limitKey(req), now);
    const size = Math.min(Math.max(0, bytes), DOWNLOAD_BYTES.capacity);
    if (bucket.files >= 1 && bucket.bytes >= size) {
        bucket.files -= 1;
        bucket.bytes -= size;
        return 0;
    }
    return Math.max(1, Math.ceil(Math.max(
        bucket.files < 1 ? (1 - bucket.files) / DOWNLOAD_FILES.perSecond : 0,
        bucket.bytes < size ? (size - bucket.bytes) / DOWNLOAD_BYTES.perSecond : 0,
    )));
}
