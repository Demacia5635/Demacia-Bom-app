import { describe, expect, it } from "vitest";
import { dragWidth, edgeScrollStep } from "../../../../shared/table/hooks/useColumnResize";

describe("dragWidth", () => {
  it("moves the edge exactly with the pointer", () => {
    expect(dragWidth({ startWidth: 150, startX: 500, x: 530, scrolled: 0, min: 60 })).toBe(180);
    expect(dragWidth({ startWidth: 150, startX: 500, x: 470, scrolled: 0, min: 60 })).toBe(120);
  });

  it("adds what the table scrolled during the drag", () => {
    expect(dragWidth({ startWidth: 150, startX: 500, x: 500, scrolled: 40, min: 60 })).toBe(190);
  });

  it("never goes below the minimum", () => {
    expect(dragWidth({ startWidth: 150, startX: 500, x: 300, scrolled: 0, min: 100 })).toBe(100);
  });

  it("rounds to whole pixels", () => {
    expect(dragWidth({ startWidth: 150.4, startX: 500, x: 500.3, scrolled: 0, min: 60 })).toBe(151);
  });
});

describe("edgeScrollStep", () => {
  it("does not scroll away from the right edge", () => {
    expect(edgeScrollStep(900, 1000)).toBe(0);
    expect(edgeScrollStep(960, 1000)).toBe(0);
  });

  it("scrolls faster the closer the pointer is to the edge", () => {
    const near = edgeScrollStep(970, 1000);
    const nearer = edgeScrollStep(990, 1000);
    expect(near).toBeGreaterThan(0);
    expect(nearer).toBeGreaterThan(near);
  });

  it("caps the step", () => {
    expect(edgeScrollStep(1000, 1000)).toBe(20);
    expect(edgeScrollStep(1200, 1000)).toBe(20);
  });
});
