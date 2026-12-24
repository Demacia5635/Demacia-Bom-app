import { beforeEach, describe, expect, it, vi } from "vitest";

// Part Studio card edits carry over to the assembly (the user's decision, 2026-12-24).
(globalThis as { addEventListener?: unknown }).addEventListener ??= () => {};
vi.mock("../../../../../shared/util/api/ApiService", () => ({ fetchFromApi: vi.fn(), authHeader: () => ({}), setAuthHooks: () => {}, ApiRequestError: class extends Error {} }));
const store = new Map<string, string>();
(globalThis as { localStorage?: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null,
  setItem: (k: string, v: string) => void store.set(k, v),
  removeItem: (k: string) => void store.delete(k),
};
const { applyCardDrafts, clearCardDraft, draftKeyOf, saveCardDraft, syncCardDrafts, DRAFT_MAX_AGE_MS } = await import("../../../../../extension/panel/bom/rows/cardDrafts");
const { applyTableEdit } = await import("../../../../../extension/panel/bom/rows/tableEdit");
const { withChangeTracking } = await import("../../../../../extension/panel/bom/rows/rowRules");
const { partTypeOf } = await import("../../../../../extension/panel/bom/rows/partType");
const { testRow } = await import("./testRows");

const DAY = 24 * 60 * 60 * 1000;
/** A saved Regular belt, as either page loads it (the workspace differs: an assembly may list a version). */
const belt = (fields: { partType?: string; [k: string]: unknown } = {}) =>
  withChangeTracking(testRow({ id: "belt", name: "80T HTD Belt", source: "db", material: "Viton Rubber", partType: "regular", ...fields } as never), {
    name: "80T HTD Belt", catalogNumber: "", engineer: "", material: "Viton Rubber", price: 0, comments: "", wantStl: false, wantParasolid: false, partType: fields.partType ?? "regular",
  } as never);
/** An edit as the card makes it. */
const edit = (row: ReturnType<typeof belt>, fields: Record<string, unknown>) => applyTableEdit([row], [{ ...row, ...fields } as never], false).nextRows[0];

beforeEach(() => store.clear());

describe("Part Studio card drafts", () => {
  it("are keyed by document, element, part and configuration, not the workspace or version", () => {
    expect(draftKeyOf(belt())).toBe(draftKeyOf(belt({ wvmType: "v", wvmID: "v".repeat(24) })));
    expect(draftKeyOf(belt({ configuration: "default" }))).toBe(draftKeyOf(belt()));
    expect(draftKeyOf(belt({ configuration: "Size=10" }))).not.toBe(draftKeyOf(belt()));
    expect(draftKeyOf(belt({ isAssembly: true }))).toBe("");
    expect(draftKeyOf(belt({ isStandardContent: true }))).toBe("");
  });

  it("carry a card's Part type to the assembly, marked as an edit", () => {
    saveCardDraft(edit(belt(), { partType: "purchased" }), 1000);
    const [row] = applyCardDrafts([belt({ wvmType: "v" })], 0, 2000);
    expect(partTypeOf(row)).toBe("purchased");
    expect(row.modified).toContain("partType");
  });

  it("carry other card edits too, but not the catalog number (it went to Onshape)", () => {
    saveCardDraft(edit(belt(), { material: "Nylon", comments: "cut to length", catalogNumber: "2603-1101" }), 1000);
    const [row] = applyCardDrafts([belt()], 0, 2000);
    expect(row).toMatchObject({ material: "Nylon", comments: "cut to length", catalogNumber: "" });
  });

  it("apply the Part type first, so a part made Regular again takes the rest", () => {
    saveCardDraft(edit(edit(belt({ partType: "purchased" }), { partType: "regular" }), { material: "Nylon" }), 1000);
    const [row] = applyCardDrafts([belt({ partType: "purchased" })], 0, 2000);
    expect(partTypeOf(row)).toBe("regular");
    expect(row.material).toBe("Nylon");
  });

  it("lose to the assembly's own newer edit, and win over an older one", () => {
    saveCardDraft(edit(belt(), { material: "Nylon" }), 5000);
    const assemblyEdited = edit(belt(), { material: "PLA" });
    expect(applyCardDrafts([assemblyEdited], 9000, 10000)[0].material).toBe("PLA"); // saved copy newer than the draft
    expect(applyCardDrafts([assemblyEdited], 1000, 10000)[0].material).toBe("Nylon"); // draft newer
  });

  it("are cleared by a revert on the card, a publish, or after 30 days", () => {
    const edited = edit(belt(), { partType: "purchased" });
    saveCardDraft(edited, 1000);
    saveCardDraft(belt(), 2000); // reverted: no edits left
    expect(store.size).toBe(0);

    saveCardDraft(edited, 1000);
    clearCardDraft(edited);
    expect(store.size).toBe(0);

    saveCardDraft(edited, 1000);
    expect(partTypeOf(applyCardDrafts([belt()], 0, 1000 + DRAFT_MAX_AGE_MS + DAY)[0])).toBe("regular");
    expect(store.size).toBe(0);
  });

  it("give up a field the assembly reverted or changed, keeping the rest", () => {
    saveCardDraft(edit(belt(), { partType: "purchased", comments: "spare" }), 1000);
    const [applied] = applyCardDrafts([belt()], 0, 2000);
    syncCardDrafts([{ ...applied, comments: "" } as never], 3000);
    const [again] = applyCardDrafts([belt()], 0, 4000);
    expect(partTypeOf(again)).toBe("purchased");
    expect(again.comments).toBe("");
  });

  it("keep an edit's time when it's saved again unchanged", () => {
    const edited = edit(belt(), { material: "Nylon" });
    saveCardDraft(edited, 1000);
    saveCardDraft(edit(edited, { comments: "x" }), 8000);
    // The material is from 1000: an assembly edit saved at 5000 beats it; the comment (8000) still applies.
    const [row] = applyCardDrafts([edit(belt(), { material: "PLA" })], 5000, 9000);
    expect(row).toMatchObject({ material: "PLA", comments: "x" });
  });

  it("leave rows without a draft as they are (the same array)", () => {
    const rows = [belt()];
    expect(applyCardDrafts(rows, 0, 1000)).toBe(rows);
  });
});
