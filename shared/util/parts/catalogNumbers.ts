/**
 * Catalog number rules (used by the BOM extension and by "Create work order").
 *
 * Numbers look like AABB-CDEF: AA = year (2027 -> 27), BB = project, and CDEF
 * places the item in the assembly tree:
 *  - Assemblies end in 0. Their level is how many of C, D, E are used:
 *    AABB-0000 = the whole project, C000 = a main assembly, CD00 inside C000,
 *    CDE0 inside CD00 (e.g. 2603-1110 in 2603-1100 in 2603-1000). A
 *    sub-assembly is exactly one level below its parent and starts with its
 *    parent's digits. The top assembly is AABB-0000 or AABB-C000.
 *  - Parts don't end in 0 and start with their assembly's digits (2603-11xx
 *    in 2603-1100), unless they belong to one of its sub-assemblies.
 *  - E may be skipped: a CDE0 assembly also owns the following CD(E+1)x,
 *    CD(E+2)x... numbers up to its next sibling assembly (with sub-assemblies
 *    1110 and 1130 in 1100, part 1122 belongs to 1110). D can't be skipped.
 *  - Everything made for this project uses the top's AABB. Items from an
 *    earlier year (smaller AA) are reused, so they're fine where they are.
 *  - A number is used by one item only.
 *  - AABB-0001 to AABB-0009 are project-wide parts: they fit in any assembly
 *    of the project (isProjectWidePart). The other rules still apply to them.
 * Bought items (Standard Content, vendor parts, items marked standard) are skipped.
 */

export const CATALOG_NUMBER_FORMAT = /^\d{4}-\d{4}$/;

/** One item of the tree being checked. */
export interface CatalogNode {
  /** Record / row ID: the same item used in several places has the same id. */
  id: string;
  name: string;
  number: string;
  isAssembly: boolean;
  /** Bought (Standard Content, vendor, marked standard): not checked. */
  exempt: boolean;
  children: CatalogNode[];
}

/**
 * What a problem is, for a translated text (parts.strings.ts,
 * catalogProblemText). This file stays free of the language code: the server
 * imports it too, and its messages stay English.
 */
export type CatalogProblemCode =
  | "topNotNumber"
  | "topMissing"
  | "topWrongLevel"
  | "notNumber"
  | "missing"
  | "wrongProject"
  | "partEndsInZero"
  | "partOutsideRange"
  | "partInSubRange"
  | "assemblyNotEndInZero"
  | "tooDeep"
  | "wrongLevel"
  | "subOutsideRange"
  | "duplicate";

export interface CatalogProblem {
  id: string;
  /** In English. */
  message: string;
  code: CatalogProblemCode;
  /**
   * The values in the message. A range comes as rangeFrom / rangeTo (rangeTo
   * "" for one block; "2603-111x" to "2603-112x" otherwise), likewise
   * subRangeFrom / subRangeTo.
   */
  vars: Record<string, string>;
}

interface Parsed {
  text: string;
  aa: number;
  aabb: string;
  /** C, D, E, F */
  digits: number[];
}

function parse(number: string): Parsed | null {
  const text = number.trim();
  if (!CATALOG_NUMBER_FORMAT.test(text)) return null;
  return { text, aa: Number(text.slice(0, 2)), aabb: text.slice(0, 4), digits: text.slice(5).split("").map(Number) };
}

/** Assembly level: how many of C, D, E are used (0 = AABB-0000). */
function levelOf(p: Parsed): number {
  for (let i = 2; i >= 0; i--) if (p.digits[i] !== 0) return i + 1;
  return 0;
}

/** AABB-000x (x = 1-9): a project-wide part number, which fits in any assembly. */
export function isProjectWidePart(p: Parsed): boolean {
  return p.digits[0] === 0 && p.digits[1] === 0 && p.digits[2] === 0 && p.digits[3] !== 0;
}

const startsWith = (p: Parsed, digits: number[]) => digits.every((d, i) => p.digits[i] === d);

/** The numbers an assembly owns (before taking out its sub-assemblies'). */
interface Range {
  contains(p: Parsed): boolean;
  /** e.g. "2603-11xx", or "2603-111x to 2603-112x" */
  describe: string;
  /** The range's ends ("" `to` for one block). */
  from: string;
  to: string;
}

function rangeOf(a: Parsed, level: number, siblingEs: number[]): Range {
  const head = a.digits.slice(0, level);
  if (level < 3) {
    return {
      contains: (p) => p.aabb === a.aabb && startsWith(p, head),
      describe: `${a.aabb}-${head.join("")}${"x".repeat(4 - level)}`,
      from: `${a.aabb}-${head.join("")}${"x".repeat(4 - level)}`,
      to: "",
    };
  }
  // CDE0: also the skipped E values up to the next sibling assembly.
  const e = a.digits[2];
  const nextE = Math.min(10, ...siblingEs.filter((s) => s > e));
  const cd = a.digits.slice(0, 2);
  const last = nextE - 1;
  return {
    contains: (p) => p.aabb === a.aabb && startsWith(p, cd) && p.digits[2] >= e && p.digits[2] <= last,
    describe:
      last === e
        ? `${a.aabb}-${cd.join("")}${e}x`
        : `${a.aabb}-${cd.join("")}${e}x to ${a.aabb}-${cd.join("")}${last}x`,
    from: `${a.aabb}-${cd.join("")}${e}x`,
    to: last === e ? "" : `${a.aabb}-${cd.join("")}${last}x`,
  };
}

/**
 * The number helpers for other code (the panel's automatic numbers):
 * parseCatalogNumber("2603-1120") gives the parts (null when not AABB-CDEF),
 * catalogLevelOf its assembly level, catalogRangeOf the numbers an assembly
 * at that level owns (siblingEs: the E digits of its sibling assemblies).
 */
export { parse as parseCatalogNumber, levelOf as catalogLevelOf, rangeOf as catalogRangeOf };
export type { Parsed as ParsedCatalogNumber, Range as CatalogRange };

/** Example number one level below `a` (for messages). */
function exampleBelow(a: Parsed, level: number): string {
  const digits = [...a.digits];
  digits[level] = 1;
  return `${a.aabb}-${digits.join("")}`;
}

/**
 * The other items with the same catalog number, for "The catalog number X is
 * also used by …" / "המק״ט X משמש גם …" (website, panel and server alike):
 * - en: `the part "A"`, `the part "A" and the assembly "B"`, `the part "A", the part "B" and the assembly "C"`;
 * - he: `את החלק "A"`, `את החלק "A" ואת המכלול "B"`, `את החלק "A", את החלק "B" ואת המכלול "C"`
 *   (names kept whole, U+2068 … U+2069).
 * Both languages here, not in a strings file: this file imports no language
 * files (the server uses it).
 */
export function otherItemsText(items: { name: string; isAssembly: boolean }[], lang: "en" | "he"): string {
  const words =
    lang === "he"
      ? items.map((n) => `את ${n.isAssembly ? "המכלול" : "החלק"} "⁨${n.name}⁩"`)
      : items.map((n) => `the ${n.isAssembly ? "assembly" : "part"} "${n.name}"`);
  if (words.length < 2) return words.join("");
  const and = lang === "he" ? " ו" : " and ";
  return `${words.slice(0, -1).join(", ")}${and}${words[words.length - 1]}`;
}

/** Problems with the numbers in a tree (the root is the top assembly). */
export function checkCatalogTree(root: CatalogNode): CatalogProblem[] {
  const problems: CatalogProblem[] = [];
  const flagged = new Set<string>();
  const problem = (node: CatalogNode, code: CatalogProblemCode, vars: Record<string, string>, message: string) => {
    const key = `${node.id}\n${message}`;
    if (flagged.has(key)) return;
    flagged.add(key);
    problems.push({ id: node.id, message, code, vars });
  };
  const rangeVars = (r: Range, prefix = "range") => ({ [`${prefix}From`]: r.from, [`${prefix}To`]: r.to });

  const top = parse(root.number);
  if (!top) {
    if (root.number.trim()) problem(root, "topNotNumber", { number: root.number }, `"${root.number}" isn't a catalog number. Catalog numbers look like 2603-1000: change it in Onshape.`);
    else problem(root, "topMissing", {}, "This assembly has no catalog number. Give it one in Onshape, like 2603-1000 for a main assembly or 2603-0000 for the whole project.");
  } else if (top.digits[3] !== 0 || levelOf(top) > 1) {
    const example = `${top.aabb}-${top.digits[0] || 1}000`;
    problem(root, "topWrongLevel", { example, number: top.text }, `"${top.text}" is a sub-assembly's number, but this is the top assembly. Give it a main assembly number like ${example}.`);
  }

  /**
   * Checks the children of assembly `node`. `self` is its parsed number and
   * `level` its level when the number is usable for placing children (else null).
   */
  const visit = (node: CatalogNode, self: Parsed | null, level: number | null, range: Range | null, project: Parsed | null) => {
    const label = self ? self.text : `"${node.name}"`;
    // Sub-assemblies that place numbers (valid, this project, right level).
    const subs: { node: CatalogNode; parsed: Parsed; level: number }[] = [];
    for (const child of node.children) {
      if (!child.isAssembly || child.exempt) continue;
      const p = parse(child.number);
      if (!p || !project || p.aabb !== project.aabb || p.digits[3] !== 0) continue;
      subs.push({ node: child, parsed: p, level: levelOf(p) });
    }
    const level3Es = subs.filter((s) => s.level === 3).map((s) => s.parsed.digits[2]);
    const subRanges = subs.map((s) => ({ ...s, range: rangeOf(s.parsed, s.level, level3Es) }));

    for (const child of node.children) {
      if (child.exempt) continue;
      const p = parse(child.number);
      if (!p) {
        if (child.number.trim()) problem(child, "notNumber", { number: child.number }, `"${child.number}" isn't a catalog number. Catalog numbers look like 2603-1101: change it in Onshape.`);
        else problem(child, "missing", {}, "No catalog number. Give it one in Onshape, like 2603-1101.");
        if (child.isAssembly) visit(child, null, null, null, project);
        continue;
      }

      // From an earlier year: reused as it is. Its insides follow its own numbers.
      if (project && p.aa < project.aa) {
        if (child.isAssembly) visit(child, p, levelOf(p), rangeOf(p, levelOf(p), []), p);
        continue;
      }
      const wrongProject = !!project && p.aabb !== project.aabb;
      if (wrongProject) {
        problem(child, "wrongProject", { project: project!.aabb, actual: p.aabb }, `Made for this project, so its number should start with ${project!.aabb}- (not ${p.aabb}-). Only things reused from an earlier year keep their old number.`);
      }

      if (!child.isAssembly) {
        if (p.digits[3] === 0) {
          problem(child, "partEndsInZero", { number: p.text }, `${p.text} ends in 0, but numbers ending in 0 are for assemblies. Give this part a number ending in 1 to 9.`);
        } else if (!wrongProject && range && level !== null && !isProjectWidePart(p)) {
          const owner = subRanges.find((s) => s.range.contains(p));
          if (!range.contains(p)) {
            problem(child, "partOutsideRange", { number: p.text, label, ...rangeVars(range) }, `${p.text} doesn't fit in ${label}: the parts in it are numbered ${range.describe}. Change the number, or move the part.`);
          } else if (owner) {
            problem(child, "partInSubRange", { number: p.text, sub: owner.parsed.text, label, ...rangeVars(owner.range, "subRange") }, `${p.text} is numbered as a part of sub-assembly ${owner.parsed.text} (${owner.range.describe}), but it's used directly in ${label}. Move it into ${owner.parsed.text}, or change its number.`);
          }
        }
        continue;
      }

      // A sub-assembly.
      const childLevel = levelOf(p);
      if (p.digits[3] !== 0) {
        const example = `${p.aabb}-${p.digits.slice(0, 3).join("")}0`;
        problem(child, "assemblyNotEndInZero", { number: p.text, example }, `${p.text} is an assembly, so its number should end in 0, like ${example}.`);
      } else if (!wrongProject && self && level !== null && range) {
        if (level >= 3) {
          problem(child, "tooDeep", { label, number: p.text }, `${label} is already at the deepest level, so it can't hold another sub-assembly (${p.text}). Move ${p.text} one level up in Onshape.`);
        } else if (childLevel !== level + 1) {
          const example = exampleBelow(self, level);
          problem(child, "wrongLevel", { number: p.text, label, example }, `${p.text} is numbered at the wrong level: a sub-assembly right inside ${label} should be numbered like ${example}.`);
        } else if (!range.contains(p)) {
          problem(child, "subOutsideRange", { number: p.text, label, ...rangeVars(range) }, `${p.text} doesn't fit in ${label}: the sub-assemblies in it are numbered ${range.describe}. Change the number, or move the sub-assembly.`);
        }
      }
      const own = subRanges.find((s) => s.node === child);
      const usable = p.digits[3] === 0 && !wrongProject;
      visit(child, usable ? p : null, usable ? childLevel : null, own?.range ?? (usable ? rangeOf(p, childLevel, []) : null), project);
    }
  };

  const topUsable = top && top.digits[3] === 0 ? top : null;
  visit(
    root,
    topUsable,
    topUsable ? levelOf(topUsable) : null,
    topUsable ? rangeOf(topUsable, levelOf(topUsable), []) : null,
    top
  );

  // A number used by more than one item.
  const byNumber = new Map<string, Map<string, CatalogNode>>();
  const collect = (node: CatalogNode) => {
    const p = !node.exempt ? parse(node.number) : null;
    if (p) {
      const items = byNumber.get(p.text) ?? new Map<string, CatalogNode>();
      items.set(node.id, node);
      byNumber.set(p.text, items);
    }
    node.children.forEach(collect);
  };
  collect(root);
  for (const [number, items] of byNumber) {
    if (items.size < 2) continue;
    for (const node of items.values()) {
      const list = [...items.values()].filter((n) => n !== node);
      const others = otherItemsText(list, "en");
      problem(node, "duplicate", { number, others, othersHe: otherItemsText(list, "he") }, `The catalog number ${number} is also used by ${others}. Each part and assembly needs its own number.`);
    }
  }

  return problems;
}
