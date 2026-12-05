/**
 * How full the publish progress bar is. "N of M done" counts whole items, but
 * the first items run together and take a while, so a bar filled by whole
 * items alone sat at 0 at the start. Each item instead gets partial credit as
 * its steps finish: its exports and uploads (thumbnail, STL, Parasolid: only
 * the ones it has), reading its size and shape, and its save. An item counts
 * as 1 once it's done (saved, failed or skipped); one with nothing to export
 * gets its credit from the steps it does have.
 *
 * One fill for the whole publish (upload, then save): it never goes back, and
 * reaches 1 only when every item is done.
 */

/** An item not done yet is at most this full (its save, at least, is still to come). */
const MAX_UNFINISHED_ITEM = 0.95;
/** The bar while anything is left: never quite full. */
const MAX_UNFINISHED_BAR = 0.99;

export interface PublishFill {
  /** `id` has `steps` more steps to do. */
  plan(id: string, steps?: number): void;
  /** One of `id`'s steps finished. */
  stepDone(id: string): void;
  /** `id` is done (saved, failed or skipped): it counts as 1. */
  finish(id: string): void;
  /** 0..1, never less than before; 1 only when all `total` items are done. */
  fraction(): number;
}

export function createPublishFill(total: number): PublishFill {
  const items = new Map<string, { planned: number; done: number; credit: number; finished: boolean }>();
  const item = (id: string) => {
    let it = items.get(id);
    if (!it) items.set(id, (it = { planned: 0, done: 0, credit: 0, finished: false }));
    return it;
  };
  /** An item's own credit never drops (a step planned late would lower done/planned). */
  const recredit = (it: { planned: number; done: number; credit: number; finished: boolean }) => {
    if (it.finished) return;
    const share = it.planned > 0 ? Math.min(it.done, it.planned) / it.planned : 0;
    it.credit = Math.max(it.credit, Math.min(MAX_UNFINISHED_ITEM, share));
  };
  let shown = 0;
  return {
    plan(id, steps = 1) {
      const it = item(id);
      it.planned += Math.max(0, steps);
      recredit(it);
    },
    stepDone(id) {
      const it = item(id);
      it.done += 1;
      recredit(it);
    },
    finish(id) {
      const it = item(id);
      it.finished = true;
      it.credit = 1;
    },
    fraction() {
      let sum = 0;
      let finished = 0;
      for (const it of items.values()) {
        sum += it.credit;
        if (it.finished) finished += 1;
      }
      const all = total > 0 && finished >= total;
      const raw = all ? 1 : total > 0 ? Math.min(MAX_UNFINISHED_BAR, sum / total) : 0;
      shown = Math.max(shown, raw);
      return shown;
    },
  };
}

/**
 * Seconds left in a publish, from how full its bar is (one fill across the
 * upload and the save, so the guess doesn't restart when the save begins);
 * undefined until it's 5% full (too early to guess).
 */
export function estimateSecondsLeft(startedAt: number, fraction: number, now = Date.now()): number | undefined {
  if (fraction < 0.05 || fraction >= 1) return undefined;
  return Math.round(((now - startedAt) * (1 - fraction)) / fraction / 1000);
}
