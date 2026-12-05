import { describe, expect, it } from "vitest";
import { createPublishFill, estimateSecondsLeft } from "../../../../../extension/panel/bom/publish/publishFill";

describe("publish bar fill", () => {
  it("gives partial credit per finished step before any item is done", () => {
    const fill = createPublishFill(2);
    fill.plan("a", 1); // its save
    fill.plan("b", 1);
    expect(fill.fraction()).toBe(0);
    // "a": thumbnail and STL (export + upload each), size, shape.
    fill.plan("a", 6);
    fill.stepDone("a");
    fill.stepDone("a");
    // 2 of a's 7 steps, of 2 items.
    expect(fill.fraction()).toBeCloseTo(2 / 7 / 2);
    for (let i = 0; i < 4; i++) fill.stepDone("a");
    // Every upload step done: 6 of 7, still short of the save.
    expect(fill.fraction()).toBeCloseTo(6 / 7 / 2);
    fill.finish("a");
    expect(fill.fraction()).toBeCloseTo(0.5);
  });

  it("an item with nothing to export counts as 1 when done", () => {
    const fill = createPublishFill(2);
    fill.plan("asm", 1); // a sub-assembly with an unchanged picture: only its save
    fill.plan("p", 1);
    fill.plan("p", 0); // a part whose files, size and shape are all kept
    expect(fill.fraction()).toBe(0);
    fill.finish("asm");
    expect(fill.fraction()).toBeCloseTo(0.5);
    fill.finish("p");
    expect(fill.fraction()).toBe(1);
  });

  it("a failed export still finishes the item", () => {
    const fill = createPublishFill(1);
    fill.plan("p", 3);
    fill.finish("p"); // failed in the upload phase: nothing more will happen to it
    expect(fill.fraction()).toBe(1);
  });

  it("never goes backwards, even when a step is planned late", () => {
    const fill = createPublishFill(1);
    fill.plan("a", 2);
    fill.stepDone("a");
    const before = fill.fraction();
    expect(before).toBeCloseTo(0.5);
    fill.plan("a", 8); // e.g. a thumbnail found to be needed later: 1 of 10
    expect(fill.fraction()).toBe(before);
    fill.stepDone("a");
    expect(fill.fraction()).toBe(before);

    // Random steps on several items: never less than the step before.
    const many = createPublishFill(5);
    let last = 0;
    let seed = 7;
    const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let i = 0; i < 300; i++) {
      const id = `i${rand(5)}`;
      const op = rand(3);
      if (op === 0) many.plan(id, rand(3));
      else if (op === 1) many.stepDone(id);
      else if (rand(10) === 0) many.finish(id);
      const now = many.fraction();
      expect(now).toBeGreaterThanOrEqual(last);
      last = now;
    }
  });

  it("is never full before every item is done", () => {
    const fill = createPublishFill(3);
    fill.finish("a");
    fill.finish("b");
    fill.plan("root", 1);
    // Steps done beyond what was planned don't fill it either.
    for (let i = 0; i < 10; i++) fill.stepDone("root");
    expect(fill.fraction()).toBeLessThan(1);
    fill.finish("root");
    expect(fill.fraction()).toBe(1);
  });

  it("finishing the same item twice doesn't count it twice", () => {
    const fill = createPublishFill(2);
    fill.finish("a");
    fill.finish("a");
    expect(fill.fraction()).toBeCloseTo(0.5);
  });
});

describe("time left from the fill", () => {
  it("is unknown until 5% full and when full", () => {
    expect(estimateSecondsLeft(0, 0.04, 60_000)).toBeUndefined();
    expect(estimateSecondsLeft(0, 1, 60_000)).toBeUndefined();
  });
  it("scales the time so far by what's left", () => {
    // A quarter done in a minute: three more minutes.
    expect(estimateSecondsLeft(0, 0.25, 60_000)).toBe(180);
  });
});
