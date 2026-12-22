import { afterEach, describe, expect, it, vi } from "vitest";

// Part type (#44): Regular / Standard / Purchased replaces the Standard tick (the user's rules, 2026-12-21).
// Telemetry (reached through the imports) listens for the page closing: give it a stand-in.
(globalThis as { addEventListener?: unknown }).addEventListener ??= () => {};
vi.mock("../../../../../shared/util/api/ApiService", () => ({ fetchFromApi: vi.fn(), authHeader: () => ({}), setAuthHooks: () => {}, ApiRequestError: class extends Error {} }));
const { setLanguage } = await import("../../../../../extension/panel/i18n/language");
const { isBoughtRow, partTypeLabel, partTypeOf } = await import("../../../../../extension/panel/bom/rows/partType");
const { applyTableEdit } = await import("../../../../../extension/panel/bom/rows/tableEdit");
const { canPickPartType, describeFieldValue, isLockedRow, withChangeTracking } = await import("../../../../../extension/panel/bom/rows/rowRules");
const { markMirroredBought } = await import("../../../../../extension/panel/bom/rows/mirrorCopies");
const { findWorkOrderProblems } = await import("../../../../../extension/panel/bom/problems/workOrderProblems");
const { resolvePartRow } = await import("../../../../../extension/panel/bom/load/treeLoader");
const { parseOnshapeBomTable } = await import("../../../../../extension/panel/bom/load/onshapeBom");
const { explainPublishError } = await import("../../../../../extension/panel/bom/publish/publishErrors");
const { testRow } = await import("./testRows");
import type { OnshapeBomTable } from "../../../../../extension/panel/bom/load/onshapeBom";
import type { PartModel } from "../../../../../shared/util/misc/models";

afterEach(() => setLanguage("en"));

const loaded = (fields: Parameters<typeof testRow>[0]) => withChangeTracking(testRow(fields), null);

describe("a row's Part type", () => {
  it("Standard Content is always Standard; no pick is Regular; Standard and Purchased are bought", () => {
    expect(partTypeOf(testRow({ isStandardContent: true, partType: "regular" }))).toBe("standard");
    expect(partTypeOf(testRow({}))).toBe("regular");
    expect(isBoughtRow(testRow({ partType: "standard" }))).toBe(true);
    expect(isBoughtRow(testRow({ partType: "purchased" }))).toBe(true);
    expect(isBoughtRow(testRow({ partType: "regular" }))).toBe(false);
    // A vendor alone doesn't make a row bought: the load marks it Purchased (vendorPurchased.ts).
    expect(isBoughtRow(testRow({ vendor: "McMaster" }))).toBe(false);
  });

  it("is shown in the language picked; the stored value stays the key", () => {
    expect([partTypeLabel("regular"), partTypeLabel("standard"), partTypeLabel("purchased")]).toEqual(["Regular part", "Standard", "Purchased"]);
    setLanguage("he");
    expect([partTypeLabel("regular"), partTypeLabel("standard"), partTypeLabel("purchased")]).toEqual(["חלק רגיל", "פריט סטנדרטי", "פריט קנוי"]);
    expect(describeFieldValue("partType", "purchased")).toBe("פריט קנוי");
  });

  it("can be picked on any row but Standard Content and a bought kit's insides", () => {
    expect(canPickPartType(testRow({ vendor: "McMaster" }))).toBe(true);
    expect(canPickPartType(testRow({ partType: "purchased" }))).toBe(true);
    expect(canPickPartType(testRow({ isAssembly: true, parentId: null }))).toBe(true);
    expect(canPickPartType(testRow({ isStandardContent: true }))).toBe(false);
    expect(canPickPartType(testRow({ insideBought: true }))).toBe(false);
  });
});

describe("editing the Part type in the table", () => {
  it("locks a bought row's other cells, and changing it back unlocks them", () => {
    const rows = [loaded({ id: "p", name: "Bearing", source: "db" })];
    const bought = applyTableEdit(rows, [{ ...rows[0], partType: "purchased" }], false);
    expect(bought.nextRows[0].modified).toEqual(["partType"]);
    expect(isLockedRow(bought.nextRows[0])).toBe(true);
    const renamed = applyTableEdit(bought.nextRows, [{ ...bought.nextRows[0], name: "Other" }], false);
    expect([renamed.nextRows[0].name, renamed.blocked]).toEqual(["Bearing", true]);
    const back = applyTableEdit(bought.nextRows, [{ ...bought.nextRows[0], partType: "regular" }], false);
    expect(back.nextRows[0].modified).toEqual([]);
    expect(isLockedRow(back.nextRows[0])).toBe(false);
  });

  it("a vendor part: only its Part type; Standard Content: not even that; a value that isn't a type is refused", () => {
    const vendor = loaded({ id: "v", name: "Bearing", vendor: "McMaster", source: "db" });
    const picked = applyTableEdit([vendor], [{ ...vendor, partType: "purchased", name: "Other" }], false);
    expect([picked.nextRows[0].partType, picked.nextRows[0].name, picked.blocked]).toEqual(["purchased", "Bearing", true]);
    expect(picked.nextRows[0].modified).toEqual(["partType"]);

    const screw = loaded({ id: "s", isStandardContent: true, partType: "standard" });
    expect(applyTableEdit([screw], [{ ...screw, partType: "regular" }], false).nextRows[0].partType).toBe("standard");

    const p = loaded({ id: "p", source: "db" });
    const pasted = applyTableEdit([p], [{ ...p, partType: "motor" as never }], false);
    expect([pasted.nextRows[0].partType, pasted.blocked]).toEqual([p.partType, true]);
  });
});

describe("loading the Part type", () => {
  const line = (itemSource: Record<string, unknown> = {}) =>
    parseOnshapeBomTable({
      id: "bom",
      name: "BOM of Gripper",
      headers: [],
      items: [{ item: "1", name: "Bearing", itemSource: { documentId: "d".repeat(24), elementId: "e".repeat(24), wvmId: "w".repeat(24), wvmType: "w", partId: "JHD", ...itemSource } }],
    } as unknown as OnshapeBomTable)[0];
  const src = (record: Partial<PartModel> | null) => ({
    onshapeBom: async () => {
      throw new Error("not used");
    },
    dbBom: async () => {
      throw new Error("not used");
    },
    dbPart: async () => {
      if (!record) throw Object.assign(new Error("not found"), { statusCode: 404 });
      return { name: "Bearing", catalogNumber: "2714-0001", ...record } as PartModel;
    },
  });

  it("the saved type; the old tick is Purchased; a vendor alone is Regular; Standard Content is Standard", async () => {
    const purchased = await resolvePartRow(null, line(), null, src({ partType: "purchased", engineer: "Standard Part" }) as never);
    expect([purchased.partType, purchased.partTypeSaved, purchased.modified]).toEqual(["purchased", "purchased", []]);
    const ticked = await resolvePartRow(null, line(), null, src({ isStandardContent: true, markedStandard: true }) as never);
    expect([ticked.partType, ticked.partTypeSaved]).toEqual(["purchased", undefined]);
    const vendor = await resolvePartRow(null, line(), null, src({ vendor: "McMaster" }) as never);
    expect(vendor.partType).toBe("regular");
    const screw = await resolvePartRow(null, line({ isStandardContent: true }), null, src(null) as never);
    expect([screw.partType, screw.revision]).toEqual(["standard", "—"]);
  });
});

describe("mirrored copies of bought items", () => {
  it("start as Standard, unless a Part type was saved for them", () => {
    const rows = [
      testRow({ id: "b", entityID: "b", name: "Bearing", partType: "purchased" }),
      loaded({ id: "m", entityID: "m", name: "Bearing-Mirrored" }),
      loaded({ id: "k", entityID: "k", name: "Bearing-Mirrored", partTypeSaved: "regular" }),
    ];
    const out = markMirroredBought(rows);
    expect(out.find((r) => r.id === "m")).toMatchObject({ partType: "standard", partTypeFromMirror: true, modified: ["partType"] });
    expect(out.find((r) => r.id === "k")!.partType ?? "regular").toBe("regular");
  });

  it("an old saved tick on a mirrored copy (read as Purchased, no type saved) becomes Standard; a saved Purchased stays", () => {
    const rows = [
      testRow({ id: "b", entityID: "b", name: "Bearing", partType: "purchased" }),
      loaded({ id: "m", entityID: "m", name: "Bearing-Mirrored", partType: "purchased" }),
      loaded({ id: "k", entityID: "k", name: "Bearing-Mirrored", partType: "purchased", partTypeSaved: "purchased" }),
    ];
    const out = markMirroredBought(rows);
    expect(out.find((r) => r.id === "m")).toMatchObject({ partType: "standard", partTypeFromMirror: true });
    expect(out.find((r) => r.id === "k")).toMatchObject({ partType: "purchased" });
    expect(out.find((r) => r.id === "k")).not.toHaveProperty("partTypeFromMirror");
  });
});

describe("work-order problems", () => {
  it("a vendor part left Regular is asked for its Part type; bought ones are exempt", () => {
    const rows = [
      testRow({ id: "v", name: "Bearing", vendor: "McMaster", catalogNumber: "2714-1001", material: "" }),
      testRow({ id: "p", name: "Motor", partType: "purchased", catalogNumber: "", material: "" }),
    ];
    const problems = findWorkOrderProblems(rows, { name: "Top", number: "2714-1000" }, "");
    expect([...(problems.get("v")?.keys() ?? [])]).toContain("partType");
    expect(problems.get("v")?.has("material")).toBe(false);
    expect(problems.has("p")).toBe(false);
  });
});

describe("the server's refusals", () => {
  it("a Part type change without a signed-in user says what to do", () => {
    const x = explainPublishError({ statusCode: 403, code: "PART_TYPE_NEEDS_SIGN_IN", message: "Sign in to change the part type" });
    expect(x).toMatchObject({ expected: true, cause: "Changing a Part type needs a signed-in user." });
    expect(x.next).toContain("Sign in");
  });
});
