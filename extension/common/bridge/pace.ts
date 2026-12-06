/**
 * The hosted panel keeps its Onshape requests under the Chrome shell's own
 * limit (shellMain.ts: a token bucket of 300 a minute, at most 60 at once),
 * so they wait here instead of being refused there. A refused request never
 * reaches Onshape, so it isn't in DevTools' Network tab: a Part Studio with
 * 31 parts asked for every picture, size and shape at once (about 130
 * requests), the shell refused the ones past its 60, and every picture
 * showed "Image Load Failed" (6.1.0, 2026-12-06).
 *
 * Panel only: the shell never imports this file (its 6.0.0 build is frozen).
 */
import { bridgeOnshapeFetch } from "./client";

/** A little under the shell's 300 a minute and 60 at once, so other requests still fit. */
const PER_MINUTE = 270;
const BURST = 50;

/** A token bucket that waits for its turn (first come, first served). */
export function createPacer(perMinute: number, burst: number, now: () => number = Date.now, sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))) {
  let tokens = burst;
  let last = now();
  let queue: Promise<void> = Promise.resolve();
  const refill = () => {
    const t = now();
    tokens = Math.min(burst, tokens + ((t - last) / 60_000) * perMinute);
    last = t;
  };
  return {
    /** Resolves when one more request may go. */
    take(): Promise<void> {
      const turn = queue.then(async () => {
        refill();
        while (tokens < 1) {
          await sleep(Math.ceil(((1 - tokens) * 60_000) / perMinute));
          refill();
        }
        tokens -= 1;
      });
      queue = turn;
      return turn;
    },
  };
}

const pacer = createPacer(PER_MINUTE, BURST);

/** bridgeOnshapeFetch, after waiting for room under the shell's limit. */
export async function pacedBridgeFetch(...args: Parameters<typeof bridgeOnshapeFetch>): ReturnType<typeof bridgeOnshapeFetch> {
  await pacer.take();
  return bridgeOnshapeFetch(...args);
}
