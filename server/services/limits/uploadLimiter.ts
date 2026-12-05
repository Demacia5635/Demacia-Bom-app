/**
 * Limits on file uploads (security review H5). An upload used to count as one
 * write whatever its size, and up to 20 MB of each was held in memory, so a
 * script could fill the team's Drive or run the 512 MB server out of memory
 * with parallel uploads. Now:
 * - size by type: images (thumbnails) up to 5 MB; STL and Parasolid up to
 *   20 MB, as before. Bigger: 413.
 * - bytes per IP: a bucket of 2 GB, refilled 2 GB a day (a big first publish
 *   of about 300 parts with STL and Parasolid is well under 1 GB). Charged
 *   from Content-Length before the body is read, and corrected from the bytes
 *   actually read. Over it: 429 with Retry-After.
 * - at once: an IP has at most 3 uploads being read (8 on the whole server);
 *   more wait their turn before their body is read (the data waits in the
 *   network buffers, not in memory). Past 30 waiting for one IP, or after
 *   waiting 2 minutes: 429. The extension publishes 5 parts at once without
 *   retrying uploads, so waiting (not refusing) keeps its publishes working.
 */
import type { IncomingMessage, ServerResponse } from "node:http";
import type { NextFunction, Request, Response } from "express";
import { limitKey } from "../../middleware/auth";

export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
export const CAD_MAX_BYTES = 20 * 1024 * 1024;
const BYTES = { capacity: 2 * 1024 ** 3, perSecond: (2 * 1024 ** 3) / 86_400 };
export const PER_IP_ACTIVE = 3;
export const GLOBAL_ACTIVE = 8;
export const MAX_WAITING_PER_IP = 30;
export const MAX_WAIT_MS = 120_000;
const MAX_IPS = 5000;

/** Thumbnails; anything else allowed through checkUploadType is STL or Parasolid. */
export const isImageUpload = (fileName: string) => /\.(png|jpe?g|webp)$/i.test(fileName);
export const maxBytesOf = (fileName: string) => (isImageUpload(fileName) ? IMAGE_MAX_BYTES : CAD_MAX_BYTES);

interface Bucket { bytes: number; at: number }
const buckets = new Map<string, Bucket>();

function bucketOf(ip: string, now = Date.now()): Bucket {
    let bucket = buckets.get(ip);
    if (!bucket) {
        if (buckets.size >= MAX_IPS) buckets.delete(buckets.keys().next().value!);
        bucket = { bytes: BYTES.capacity, at: now };
        buckets.set(ip, bucket);
    }
    bucket.bytes = Math.min(BYTES.capacity, bucket.bytes + ((now - bucket.at) / 1000) * BYTES.perSecond);
    bucket.at = now;
    return bucket;
}

// ---- Uploads at once ----
const activeByIP = new Map<string, number>();
let activeTotal = 0;
const waiting: { ip: string; grant: () => void }[] = [];

const hasRoom = (ip: string) => activeTotal < GLOBAL_ACTIVE && (activeByIP.get(ip) ?? 0) < PER_IP_ACTIVE;
function take(ip: string) {
    activeTotal++;
    activeByIP.set(ip, (activeByIP.get(ip) ?? 0) + 1);
}
function release(ip: string) {
    activeTotal--;
    const left = (activeByIP.get(ip) ?? 1) - 1;
    if (left > 0) activeByIP.set(ip, left);
    else activeByIP.delete(ip);
    // The oldest waiting upload that fits now.
    for (let i = 0; i < waiting.length && activeTotal < GLOBAL_ACTIVE; ) {
        if (hasRoom(waiting[i].ip)) waiting.splice(i, 1)[0].grant();
        else i++;
    }
}

/** For #/server and tests: uploads being read and waiting. */
export const uploadStats = () => ({ active: activeTotal, waiting: waiting.length });

function tooMany(res: Response, wait: number, message: string) {
    res.setHeader("Retry-After", String(Math.max(1, Math.ceil(wait))));
    return res.status(429).json({ message });
}

/**
 * Before express.raw on the upload route: size and byte budget from
 * Content-Length, then a place among the uploads being read.
 */
export function uploadGate(req: Request<{ fileName: string }>, res: Response, next: NextFunction) {
    const ip = limitKey(req);
    const declared = Number(req.get("Content-Length")) || 0;
    const max = maxBytesOf(req.params.fileName);
    if (declared > max) {
        return res.status(413).json({ message: `This file is too big: at most ${Math.round(max / 1024 / 1024)} MB for ${isImageUpload(req.params.fileName) ? "images" : "STL and Parasolid files"}.` });
    }
    const bucket = bucketOf(ip);
    if (declared > bucket.bytes) {
        console.warn(`>>> [UPLOAD LIMIT] ${req.originalUrl}: upload bytes from one IP over the daily budget`);
        return tooMany(res, (declared - bucket.bytes) / BYTES.perSecond, "Too many uploads from here today. Try again later.");
    }
    bucket.bytes -= declared;
    res.locals.chargedUploadBytes = declared;

    const start = () => {
        take(ip);
        res.once("close", () => release(ip));
        next();
    };
    if (hasRoom(ip)) return start();
    if (waiting.filter((w) => w.ip === ip).length >= MAX_WAITING_PER_IP) {
        return tooMany(res, 5, "Too many uploads at once. Try again in a few seconds.");
    }
    const entry = {
        ip,
        grant: () => {
            clearTimeout(timer);
            start();
        },
    };
    const leave = () => {
        const i = waiting.indexOf(entry);
        if (i >= 0) waiting.splice(i, 1);
        clearTimeout(timer);
    };
    const timer = setTimeout(() => {
        leave();
        tooMany(res, 10, "The server is busy with other uploads. Try again in a few seconds.");
    }, MAX_WAIT_MS);
    timer.unref();
    // The client gave up while waiting.
    res.once("close", leave);
    waiting.push(entry);
}

/** express.raw's verify hook: charges the bytes actually read beyond Content-Length. */
export function chargeUploadBody(req: IncomingMessage, res: ServerResponse, body: Buffer): void {
    const extra = body.length - (Number((res as Response).locals?.chargedUploadBytes) || 0);
    if (extra > 0) bucketOf(limitKey(req as Request)).bytes -= extra;
}
