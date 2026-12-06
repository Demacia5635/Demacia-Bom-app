import { describe, expect, it } from "vitest";
import { bodyRowOf } from "../../../../shared/table/hooks/useRowContextMenu";

/** A stand-in element: `closest` answers from the ancestors it's given (selector → element). */
const at = (ancestors: Record<string, string>) =>
  ({
    closest: (sel: string) => {
      for (const part of sel.split(",").map((s) => s.trim())) if (ancestors[part]) return ancestors[part] as unknown as Element;
      return null;
    },
  }) as Pick<Element, "closest">;

describe("bodyRowOf", () => {
  it("finds the row of a body cell", () => {
    expect(bodyRowOf(at({ ".table-tr": "row-7", tr: "row-7" }))).toBe("row-7");
  });

  it("leaves a header cell to the column menu", () => {
    expect(bodyRowOf(at({ thead: "head", tr: "header-row" }))).toBeNull();
  });

  it("ignores a click outside any row", () => {
    expect(bodyRowOf(at({}))).toBeNull();
  });
});
