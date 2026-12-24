import { describe, expect, it } from "vitest";

// Telemetry (reached through the imports) listens for the page closing: give it a stand-in.
(globalThis as { addEventListener?: unknown }).addEventListener ??= () => {};
const { partToBomItem } = await import("../../../../extension/panel/partStudio/loadPartStudio");
const { cardChanges, cardProblems, cardStatus, fieldTitle, formatMass, isCutOff, partPublishChecks, publishBlocker, revisionNote } = await import("../../../../extension/panel/partStudio/partCards");
const { retrackRow, withChangeTracking } = await import("../../../../extension/panel/bom/rows/rowRules");
const { testRow } = await import("../bom/rows/testRows");

const key = { documentID: "a".repeat(24), wvmType: "w", wvmID: "b".repeat(24), elementID: "c".repeat(24) };

/** A part saved as revision 2, then `edits` made here. */
const savedPart = (edits: Record<string, unknown> = {}) =>
  retrackRow({ ...withChangeTracking(testRow({ id: "p", source: "db", name: "Plate", catalogNumber: "2603-1101", revision: "2", mass: 0.1 }), null), ...edits });

describe("a Part Studio part as a BOM line", () => {
  it("reads Onshape's values, its material by name, and its mass in kg", () => {
    const item = partToBomItem(
      { partId: "JHD", name: "Plate", partNumber: "2603-1101", description: "Side", material: { displayName: "Aluminum 6061" } },
      key,
      "",
      2,
      0.25
    );
    expect(item.name).toBe("Plate");
    expect(item.itemNumber).toBe("3");
    expect(item.itemSource).toMatchObject({ documentId: key.documentID, wvmType: "w", elementId: key.elementID, partId: "JHD", isStandardContent: false });
    expect(item.onshapeFields).toEqual({ partNumber: "2603-1101", description: "Side", material: "Aluminum 6061", mass: 0.25 });
  });

  it("leaves mass out when Onshape didn't give it, and reads price and comments only when the part has them", () => {
    const plain = partToBomItem({ partId: "J/D" }, key, "Size=Big", 0, undefined);
    expect(plain.onshapeFields).not.toHaveProperty("mass");
    expect(plain.onshapeFields).not.toHaveProperty("price");
    // No material in Onshape: the saved one stays (it isn't an edit to "").
    expect(plain.onshapeFields).not.toHaveProperty("material");
    expect(plain.itemSource.configuration).toBe("Size=Big");
    const custom = partToBomItem(
      { partId: "JHD", customProperties: { "6617a03ef812b159a51a8786": "12.5", "66154a7f56997c7041994212": "cut on CNC" } },
      key,
      "",
      0,
      0
    );
    expect(custom.onshapeFields).toMatchObject({ price: 12.5, comments: "cut on CNC", mass: 0 });
  });
});

describe("a card field's hover text", () => {
  it("shows the full value first when it is cut off, then the note", () => {
    expect(fieldTitle("A very long part name", true, "Click to edit")).toBe("A very long part name\nClick to edit");
    expect(fieldTitle("A very long part name", true)).toBe("A very long part name");
  });
  it("shows only the note when the value fits", () => {
    expect(fieldTitle("Plate", false, "Click to edit")).toBe("Click to edit");
    expect(fieldTitle("Plate", false)).toBeUndefined();
    expect(fieldTitle("", true, "Missing")).toBe("Missing");
  });
  it("tells a cut-off box by its text running past it", () => {
    expect(isCutOff({ scrollWidth: 120, clientWidth: 80 } as HTMLElement)).toBe(true);
    expect(isCutOff({ scrollWidth: 80, clientWidth: 80 } as HTMLElement)).toBe(false);
    expect(isCutOff(null)).toBe(false);
  });
});

describe("a card's status, changes and revision", () => {
  it("a part not saved yet is new, revision 1 on Publish", () => {
    const row = withChangeTracking(testRow({ name: "New" }), null);
    expect(cardStatus(row)).toBe("new");
    expect(cardChanges(row)).toEqual([]);
    expect(revisionNote(row)).toEqual({ now: "—", next: "1" });
  });

  it("a saved part with nothing different is up to date", () => {
    expect(cardStatus(savedPart(), { saved: { mass: 0.1 } })).toBe("current");
  });

  it("an edit makes it changed and is listed", () => {
    const row = savedPart({ name: "Plate v2" });
    expect(cardStatus(row)).toBe("changed");
    expect(cardChanges(row)).toEqual([expect.objectContaining({ field: "name", from: "Plate", to: "Plate v2" })]);
  });

  it("Onshape's mass and size differing from the saved ones are changes", () => {
    const row = { ...savedPart(), mass: 0.2, size: "20 × 10 × 5 mm" };
    const changes = cardChanges(row, { saved: { mass: 0.1, size: "10 × 10 × 5 mm" } });
    expect(changes.map((c) => c.field)).toEqual(["mass", "size"]);
    expect(changes[0]).toMatchObject({ from: "100 g", to: "200 g" });
  });

  it("an unknown mass is never a change (nothing is sent for it)", () => {
    const row = { ...savedPart(), mass: 0, massUnknown: true };
    expect(cardChanges(row, { saved: { mass: 0.1 } })).toEqual([]);
  });

  it("only a shape change raises the revision", () => {
    expect(revisionNote(savedPart({ name: "Plate v2" }), { modelChanged: true })).toEqual({ now: "2" });
    expect(revisionNote(savedPart(), { shapeChanged: true, modelChanged: true })).toEqual({ now: "2", next: "3" });
    expect(cardStatus(savedPart(), { modelChanged: true })).toBe("changed");
  });

  it("shows mass in grams below a kilogram", () => {
    expect(formatMass(0.0123)).toBe("12 g");
    expect(formatMass(0.0042)).toBe("4.2 g");
    expect(formatMass(0.25)).toBe("250 g");
    expect(formatMass(1.5)).toBe("1,500 g");
    expect(formatMass(0)).toBe("—");
  });
});

describe("what stops or warns before Publish", () => {
  it("needs a valid catalog number, its own in this Part Studio", () => {
    const a = testRow({ id: "a", catalogNumber: "" });
    expect(publishBlocker(a, [a])).toMatch(/needs a catalog number/);
    const b = testRow({ id: "b", catalogNumber: "abc" });
    expect(publishBlocker(b, [b])).toMatch(/isn't a catalog number/);
    const c = testRow({ id: "c", name: "Left", catalogNumber: "2603-1101" });
    const d = testRow({ id: "d", name: "Right", catalogNumber: "2603-1101" });
    expect(publishBlocker(c, [c, d])).toMatch(/also "Right"/);
    expect(publishBlocker(c, [c])).toBeNull();
  });

  it("warns when its record was found under another Onshape part (publishing replaces it)", () => {
    const row = testRow({ id: "here", recordId: "elsewhere", source: "db", catalogNumber: "2603-1101" });
    expect(partPublishChecks(row, null)).toEqual([expect.objectContaining({ kind: "warning", text: expect.stringMatching(/replaces that saved part/) })]);
  });

  it("doesn't warn when the record already points at this part, though its id keeps an older part ID", () => {
    // The live 2714-3006: saved as RBJD, Onshape renamed the part RRJD, onshapeID followed (2026-12-06).
    const base = `${"d".repeat(24)}_w_${"4".repeat(24)}_614c58fc23e70ef3fefcffb5`;
    const row = testRow({ id: `${base}_RRJD`, recordId: `${base}_RBJD`, recordKey: `${base}_RRJD`, source: "db", catalogNumber: "2714-3006" });
    expect(partPublishChecks(row, null)).toEqual([]);
    // Saved under another part of the same Part Studio: that is another source.
    const other = { ...row, recordKey: `${base}_RqZD` };
    expect(partPublishChecks(other, null)).toEqual([expect.objectContaining({ kind: "warning", text: expect.stringMatching(/replaces that saved part/) })]);
  });
});

describe("suppressed helper parts", () => {
  const helper = (id: string, name: string) => testRow({ id, entityID: id, name, catalogNumber: "2714-3005", material: "" });

  it("show no problems and don't count in the others' duplicate-number checks", () => {
    const real = helper("A", "2714-3005");
    const neg = helper("B", "2714-3005 negative");
    const both = cardProblems([real, neg], "Me");
    expect(both.get("A")?.get("catalogNumber")).toMatch(/also used by the part "2714-3005 negative".*suppress the ones that are only helper parts/);
    expect(both.get("A")?.get("catalogNumber")).not.toMatch(/Combine anyway|table/);

    const suppressed = new Set(["B"]);
    const after = cardProblems([real, neg], "Me", suppressed);
    expect(after.get("B")).toBeUndefined();
    expect(after.get("A")?.get("catalogNumber")).toBeUndefined();
    expect(publishBlocker(real, [real, neg], suppressed)).toBeNull();
    expect(publishBlocker(neg, [real, neg], suppressed)).toMatch(/Suppressed/);
  });
});

const { heldBack, publishAllPlan } = await import("../../../../extension/panel/partStudio/partCards");
describe("Publish all", () => {
  it("takes every new or changed card a single Publish would accept, and lists the rest with why", () => {
    const fresh = withChangeTracking(testRow({ id: "n", entityID: "n", name: "New", catalogNumber: "2603-1102" }), null);
    const edited = savedPart({ name: "Plate v2" });
    const current = { ...savedPart(), id: "c", entityID: "c", catalogNumber: "2603-1103" };
    const noNumber = withChangeTracking(testRow({ id: "x", entityID: "x", name: "No number", catalogNumber: "" }), null);
    const helper = withChangeTracking(testRow({ id: "h", entityID: "h", name: "Helper", catalogNumber: "2603-1104" }), null);
    const plan = publishAllPlan([fresh, edited, current, noNumber, helper], () => ({}), new Set(["h"]));
    expect(plan.ready.map((r) => r.id)).toEqual(["n", "p"]);
    expect(plan.skipped.map((s) => [s.row.id, s.why])).toEqual([
      ["x", expect.stringMatching(/needs a catalog number/)],
      ["h", expect.stringMatching(/Suppressed/)],
    ]);
  });

  it("Publish ready leaves out the parts with a warning or a card problem", () => {
    const a = withChangeTracking(testRow({ id: "a", entityID: "a", name: "A", catalogNumber: "2603-1102" }), null);
    const b = withChangeTracking(testRow({ id: "b", entityID: "b", name: "B", catalogNumber: "2603-1103" }), null);
    const c = withChangeTracking(testRow({ id: "c", entityID: "c", name: "C", catalogNumber: "2603-1104" }), null);
    const plan = publishAllPlan([a, b, c], () => ({}));
    const held = heldBack(plan, new Set(["b", "not-listed"]), new Map([["c", new Map()]]));
    expect([...held]).toEqual(["b", "c"]);
    expect(plan.ready.filter((r) => !held.has(r.id)).map((r) => r.id)).toEqual(["a"]);
    expect(heldBack(plan, new Set(), new Map()).size).toBe(0);
  });
});
