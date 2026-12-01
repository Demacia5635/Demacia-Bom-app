/**
 * A token bucket: `perMinute` requests a minute on average, at most `burst`
 * at once. The shell's limit on what the hosted panel can send to Onshape
 * (A2.1: 300 a minute; a large Refresh is about 150).
 */
export function createRateLimiter(perMinute: number, burst: number, now: () => number = Date.now) {
  let tokens = burst;
  let last = now();
  return {
    /** Takes one token; false when over the limit. */
    take(): boolean {
      const t = now();
      tokens = Math.min(burst, tokens + ((t - last) / 60_000) * perMinute);
      last = t;
      if (tokens < 1) return false;
      tokens -= 1;
      return true;
    },
  };
}
