import { describe, expect, it } from "vitest";
import { createPacer } from "../../../../extension/common/bridge/pace";

/** A clock the pacer's waits move forward (no real time passes). */
function fakeClock() {
  let t = 0;
  return { now: () => t, sleep: async (ms: number) => void (t += ms), at: () => t };
}

describe("the panel's pacing under the shell's Onshape limit", () => {
  it("lets a burst through at once, then spaces the rest to the rate", async () => {
    const clock = fakeClock();
    const pacer = createPacer(60, 3, clock.now, clock.sleep); // 1 a second, 3 at once
    const times: number[] = [];
    await Promise.all(Array.from({ length: 6 }, () => pacer.take().then(() => times.push(clock.at()))));
    expect(times.slice(0, 3)).toEqual([0, 0, 0]);
    expect(times.slice(3)).toEqual([1000, 2000, 3000]);
  });

  it("never lets more through in a minute than the shell allows (270 under its 300; 50 under its 60 at once)", async () => {
    const clock = fakeClock();
    const pacer = createPacer(270, 50, clock.now, clock.sleep);
    let sent = 0;
    const all = Array.from({ length: 400 }, () => pacer.take().then(() => clock.at() < 60_000 && sent++));
    await Promise.all(all);
    expect(sent).toBeLessThanOrEqual(50 + 270);
    expect(sent).toBeLessThan(60 + 300);
  });
});
