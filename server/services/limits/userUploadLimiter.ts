/**
 * Production-file uploads per person (#40, security review D2): at most 60
 * an hour each, counted by the signed-in member (on the team's shared
 * account, the member who picked their name), on top of the per-IP byte
 * budget and queue (uploadLimiter.ts).
 */
const PER_HOUR = 60;
const WINDOW_MS = 60 * 60 * 1000;
const MAX_KEYS = 5000;
const recent = new Map<string, number[]>();

/** Who an upload counts against. */
export const uploaderKey = (user: { email?: string; name?: string } | undefined) => `${user?.email ?? ""}|${user?.name ?? ""}`;

/** Takes one upload for this person: 0 when allowed, else the seconds until the next one is. */
export function takeUserUpload(key: string, now = Date.now()): number {
    const times = (recent.get(key) ?? []).filter((t) => t > now - WINDOW_MS);
    if (times.length >= PER_HOUR) {
        recent.set(key, times);
        return Math.ceil((times[0] + WINDOW_MS - now) / 1000);
    }
    if (!recent.has(key) && recent.size >= MAX_KEYS) recent.delete(recent.keys().next().value!);
    times.push(now);
    recent.set(key, times);
    return 0;
}
