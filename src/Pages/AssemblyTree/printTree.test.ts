import { describe, expect, it } from "vitest";
import { fitToPage } from "./printTree";

describe("fitToPage", () => {
  it("turns landscape for a wide tree and shrinks it into the page", () => {
    const wide = fitToPage(3000, 900);
    expect(wide.landscape).toBe(true);
    // A4 landscape less 8 mm margins is about 1062 px wide.
    expect(3000 * wide.scale).toBeLessThan(1062);
    expect(900 * wide.scale).toBeLessThan(733);
  });

  it("stays portrait for a tall tree, and never enlarges a small one", () => {
    const tall = fitToPage(800, 2400);
    expect(tall.landscape).toBe(false);
    expect(2400 * tall.scale).toBeLessThan(1062);
    expect(fitToPage(300, 200).scale).toBeLessThanOrEqual(1);
  });
});
