import { afterEach, describe, expect, it } from "vitest";
import { checkCatalogTree, otherItemsText, type CatalogNode, type CatalogProblem } from "../../../../shared/util/parts/catalogNumbers";
import { catalogProblemText, strings } from "../../../../shared/util/parts/parts.strings";
import { setLanguage } from "../../../../shared/i18n/language";

const part = (id: string, number: string): CatalogNode => ({ id, name: id, number, isAssembly: false, exempt: false, children: [] });
const asm = (id: string, number: string, children: CatalogNode[] = []): CatalogNode => ({ id, name: id, number, isAssembly: true, exempt: false, children });

/** Trees with every kind of problem. */
function allProblems(): CatalogProblem[] {
  const s2 = asm("s2", "2603-1110", [asm("deep", "2603-1120"), part("far", "2603-1141")]);
  const s1 = asm("s1", "2603-1100", [s2, asm("s3", "2603-1130"), part("d1", "2603-1102"), part("d2", "2603-1102")]);
  const root = asm("root", "2603-1000", [
    s1,
    part("missing", ""),
    part("bad", "abc"),
    part("other", "2604-1101"),
    part("zero", "2603-1010"),
    part("outside", "2603-2001"),
    part("direct", "2603-1101"),
    asm("notZero", "2603-1201"),
    asm("level", "2603-1110"),
    asm("elsewhere", "2603-2100"),
  ]);
  return [
    ...checkCatalogTree(root),
    ...checkCatalogTree(asm("t1", "")),
    ...checkCatalogTree(asm("t2", "xyz")),
    ...checkCatalogTree(asm("t3", "2603-1100")),
  ];
}

describe("catalogProblemText", () => {
  afterEach(() => setLanguage("en"));

  it("covers every code", () => {
    const codes = new Set(allProblems().map((p) => p.code));
    expect([...codes].sort()).toEqual(Object.keys(strings.en).filter((k) => k !== "rangeSpan").sort());
  });

  it("is the problem's own message in English", () => {
    const problems = allProblems();
    expect(problems.some((p) => p.message.includes(" to "))).toBe(true); // a two-block range
    for (const p of problems) expect(catalogProblemText(p), p.code).toBe(p.message);
  });

  it("is Hebrew in Hebrew, with the numbers kept", () => {
    setLanguage("he");
    const p = allProblems().find((x) => x.code === "partEndsInZero")!;
    expect(catalogProblemText(p)).not.toBe(p.message);
    expect(catalogProblemText(p)).toContain("2603-1010");
  });

  it("falls back to the message for an unknown code", () => {
    expect(catalogProblemText({ code: "nope" as never, vars: {}, message: "As it was." })).toBe("As it was.");
  });
});

describe("the same catalog number on several items (the user's wording)", () => {
  afterEach(() => setLanguage("en"));
  const A = { name: "A", isAssembly: false };
  const B = { name: "B", isAssembly: false };
  const C = { name: "C", isAssembly: true };
  const bare = (t: string) => t.replace(/[⁨⁩]/g, "");

  it("lists the other items by kind and name", () => {
    expect(otherItemsText([A], "en")).toBe('the part "A"');
    expect(otherItemsText([A, C], "en")).toBe('the part "A" and the assembly "C"');
    expect(otherItemsText([A, B, C], "en")).toBe('the part "A", the part "B" and the assembly "C"');
    expect(bare(otherItemsText([A], "he"))).toBe('את החלק "A"');
    expect(bare(otherItemsText([A, B, C], "he"))).toBe('את החלק "A", את החלק "B" ואת ההרכבה "C"');
  });

  it("says it in both languages", () => {
    const root = asm("root", "2603-1000", [part("Spacer A", "2603-1001"), asm("Gearbox", "2603-1100"), part("Spacer B", "2603-1001")]);
    const p = checkCatalogTree(root).find((x) => x.code === "duplicate" && x.id === "Spacer A")!;
    expect(catalogProblemText(p)).toBe('The catalog number 2603-1001 is also used by the part "Spacer B". Each part and assembly needs its own number.');
    setLanguage("he");
    expect(bare(catalogProblemText(p))).toBe('המק״ט 2603-1001 משמש גם את החלק "Spacer B". לכל חלק והרכבה צריך מק״ט משלו.');
  });
});
