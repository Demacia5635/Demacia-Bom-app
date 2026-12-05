/**
 * Recent Drive images kept in memory (GET /api/drive/file/id/:id), so a BOM's
 * images come from the server, not from Drive, after the first view. Least
 * recently used first out, 64 MB in all (the server has 512 MB) and at most
 * 3 MB per image. Requests for the same image at the same moment share one
 * Drive download. A Drive file's content never changes here (a re-export
 * uploads a new file with a new ID), so entries don't go stale; a deleted
 * file is dropped (forget).
 */
const MAX_BYTES = 64 * 1024 * 1024;
const MAX_ITEM = 3 * 1024 * 1024;

export interface CachedFile { data: Buffer; mimeType: string }

const cache = new Map<string, CachedFile>();
const loading = new Map<string, Promise<CachedFile>>();
let bytes = 0;

const isImage = (mimeType: string) => /^image\/(png|jpeg|gif|webp|bmp)$/i.test(mimeType);

/** The file from memory, or loaded once (shared by simultaneous callers) and kept if it's an image. */
export async function cachedFile(fileId: string, load: () => Promise<CachedFile>): Promise<CachedFile & { hit: boolean }> {
    const hit = cache.get(fileId);
    if (hit) {
        // Most recently used: move to the end.
        cache.delete(fileId);
        cache.set(fileId, hit);
        return { ...hit, hit: true };
    }
    let pending = loading.get(fileId);
    if (!pending) {
        pending = load().finally(() => loading.delete(fileId));
        loading.set(fileId, pending);
    }
    const file = await pending;
    if (isImage(file.mimeType) && file.data.length <= MAX_ITEM && !cache.has(fileId)) {
        cache.set(fileId, file);
        bytes += file.data.length;
        for (const [id, old] of cache) {
            if (bytes <= MAX_BYTES) break;
            cache.delete(id);
            bytes -= old.data.length;
        }
    }
    return { ...file, hit: false };
}

/** Drops a file (it was deleted). */
export function forgetFile(fileId: string): void {
    const old = cache.get(fileId);
    if (old) {
        cache.delete(fileId);
        bytes -= old.data.length;
    }
}

/** For #/server: how full the cache is. */
export const imageCacheStats = () => ({ images: cache.size, bytes, maxBytes: MAX_BYTES });
