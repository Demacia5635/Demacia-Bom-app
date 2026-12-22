/**
 * NumNum (shown as "AutoCATNUM (DEMO)"): automatic catalog numbers (every signed-in member in the panel; numNumPlan.ts, NumNumDialog.tsx).
 * Defaults chosen 2026-12-14 (local/NUMNUM.md); the user can change any of them.
 *
 * Pure logic only: not wired into the panel, no UI, no texts. Design notes:
 * local/NUMNUM.md. The user's requirements:
 *  1. Give each part and assembly a catalog number from its place in the tree.
 *  2. Warn when the nesting is too deep for AABB-CDEF (or a level runs out of digits).
 *  3. Line up with the numbers already there: existing numbers fix their
 *     assemblies (ass1 → ass2 → part 2714-2103 gives ass2 2714-2100 and ass1
 *     2714-2000). A number that can't work is a conflict, which the UI shows in a
 *     dialog where the user types another one (validateManualNumber).
 *
 * The rules are shared/util/parts/catalogNumbers.ts's, as the panel applies
 * them (workOrderCatalogProblems: the opened top may be an assembly at any
 * level, e.g. 2710-4200). A NumNum result must pass them, so numNum checks its
 * own result (`remainingProblems`: only conflicts' items should be left there).
 *
 * How it works:
 *  A. Project (AABB): the top's, else the newest year's among the numbers
 *     in the tree, else `options.start`'s.
 *  B. Each item is fixed (a usable number), old (an earlier year: left alone,
 *     with what's under it), free (no number) or a conflict.
 *  C. Bottom-up, free assemblies take the number their fixed insides imply
 *     (2714-2103 → 2714-2100 → 2714-2000). Insides that imply different
 *     numbers are conflicts.
 *  D. Top-down, in Onshape's order, assemblies before parts: free
 *     sub-assemblies take the lowest free digit one level down; free parts
 *     the lowest free number in their assembly's own range (not ending in 0,
 *     not in a sub-assembly's range, not used anywhere).
 */
import {
  CATALOG_NUMBER_FORMAT,
  catalogLevelOf,
  catalogRangeOf,
  isProjectWidePart,
  parseCatalogNumber,
  type CatalogNode,
  type CatalogProblem,
  type ParsedCatalogNumber,
} from "../../../../shared/util/parts/catalogNumbers";
import { workOrderCatalogProblems } from "../../../../shared/util/parts/workOrderCatalog";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export interface NumNumOptions {
  /**
   * The start of the numbers when nothing in the tree has one: "AABB-C" (the
   * year, the project and the main assembly, e.g. "2714-3"; START_FORMAT).
   * The top without a number becomes AABB-C000 (the user's choice,
   * 2026-12-14). The dialog asks for it, its example from the season's year.
   */
  start?: string;
  /**
   * "empty": only items without a number get one; a wrong number is a
   * conflict. "renumber": wrong numbers are replaced too.
   * Default: "empty". TODO: "renumber" isn't built.
   */
  mode?: "empty" | "renumber";
  /**
   * Numbers that mustn't be given out, though no item in the tree has them
   * (suggestions: a problem item's current number, another suggestion on
   * screen). They don't stop an assembly's number implied by its insides.
   */
  taken?: Iterable<string>;
}

export type NumNumConflictCode =
  /** No project number anywhere, and none given. */
  | "noProject"
  /** Text that isn't a catalog number. */
  | "notNumber"
  /** Another project's AABB (and not an earlier year). */
  | "wrongProject"
  /** Its number implies a different assembly number than its siblings'. */
  | "differentParents"
  /** Its number doesn't fit in its assembly (range, level, ends in 0...). */
  | "doesNotFit"
  /** Another item already has this number. */
  | "duplicate";

/** An item whose number can't work: the UI asks the user to keep it or type another (validateManualNumber). */
export interface NumNumConflict {
  id: string;
  name: string;
  /** Its number now ("" for none). */
  number: string;
  code: NumNumConflictCode;
  /** A number NumNum would give it instead, when it has one to offer. */
  suggested?: string;
  /** Values for the UI's text (e.g. the assembly's number, the other item's name). */
  vars: Record<string, string>;
}

export type NestingWarningCode =
  /** An assembly below CDE0: no level left for its own number. Nothing below it is numbered. */
  | "tooDeep"
  /** More than 9 sub-assemblies (or no free digit left) at one level. */
  | "noAssemblyDigit"
  /** More parts than free numbers in an assembly's range. */
  | "noPartNumber";

export interface NestingWarning {
  id: string;
  code: NestingWarningCode;
  /** Names from the top down to this item (the deepest path, for the message). */
  path: string[];
  /** The assembly's number it's in, when it has one. */
  parent?: string;
}

export interface NumNumResult {
  /** The project (AABB) used; null when there's none (a noProject conflict). */
  project: string | null;
  /** New numbers by item id (items keeping theirs aren't listed). */
  assignments: Map<string, string>;
  conflicts: NumNumConflict[];
  nestingWarnings: NestingWarning[];
  /** The panel's catalog rules on the tree with the assignments: should only name conflicts' and too-deep items. */
  remainingProblems: CatalogProblem[];
}

// ---------------------------------------------------------------------------
// Numbers (the shared rules' own parser, levels and ranges)
// ---------------------------------------------------------------------------

type Num = ParsedCatalogNumber;
const parseNum = parseCatalogNumber;
const levelOf = catalogLevelOf;
const format = (aabb: string, digits: number[]) => `${aabb}-${digits.join("")}`;

/** The assembly a part's number sits in ("2603-1102" → "2603-1100"), or null for text that isn't a catalog number. */
export function partsAssemblyNumber(number: string): string | null {
  const n = parseNum(number.trim());
  return n ? impliedParent(n, false) : null;
}

/** The assembly a number sits in, by its digits: a part's CDE0 / CD00 / C000, an assembly's one level up. */
function impliedParent(n: Num, isAssembly: boolean): string | null {
  if (!isAssembly) {
    const d = [...n.digits];
    d[3] = 0;
    return format(n.aabb, d);
  }
  const level = levelOf(n);
  if (level === 0) return null;
  const d = [...n.digits];
  d[level - 1] = 0;
  return format(n.aabb, d);
}

/**
 * Whether `n` is in assembly `a`'s numbers (level `level`). A CDE0 assembly
 * also owns the skipped E values up to its next sibling (`siblingEs`).
 */
const inRange = (a: Num, level: number, siblingEs: readonly number[], n: Num): boolean => catalogRangeOf(a, level, [...siblingEs]).contains(n);

// ---------------------------------------------------------------------------
// The tree as NumNum sees it
// ---------------------------------------------------------------------------

type Status = "fixed" | "old" | "free" | "conflict";

interface Item {
  node: CatalogNode;
  parent: Item | null;
  path: string[];
  children: Item[];
  status: Status;
  /** The number it has, or gets (fixed, implied or assigned). */
  num: Num | null;
}

/** Bought items and what's under them are skipped (they get no number). */
function buildItems(node: CatalogNode, parent: Item | null): Item {
  const item: Item = { node, parent, path: [...(parent?.path ?? []), node.name], children: [], status: "free", num: null };
  item.children = node.children.filter((c) => !c.exempt).map((c) => buildItems(c, item));
  return item;
}

function walk(item: Item, visit: (item: Item) => void) {
  visit(item);
  for (const c of item.children) walk(c, visit);
}

/** The project: the top's AABB, else the newest year's AABB among the numbers (the most used), else the option. */
/** What the dialog asks for when nothing has a number: "AABB-C". */
export const START_FORMAT = /^\d{4}-\d$/;

function findProject(root: CatalogNode, start?: string): string | null {
  const top = parseNum(root.number);
  if (top) return top.aabb;
  const counts = new Map<string, number>();
  const count = (n: CatalogNode) => {
    if (n.exempt) return;
    const p = parseNum(n.number);
    if (p) counts.set(p.aabb, (counts.get(p.aabb) ?? 0) + 1);
    n.children.forEach(count);
  };
  count(root);
  const newest = Math.max(-1, ...[...counts.keys()].map((k) => Number(k.slice(0, 2))));
  const best = [...counts.entries()].filter(([k]) => Number(k.slice(0, 2)) === newest).sort((a, b) => b[1] - a[1])[0];
  // TODO(open question): with numbers from two projects of the same year, ask instead of taking the most used.
  if (best) return best[0];
  return start && START_FORMAT.test(start.trim()) ? start.trim().slice(0, 4) : null;
}

// ---------------------------------------------------------------------------
// numNum
// ---------------------------------------------------------------------------

export function numNum(root: CatalogNode, options: NumNumOptions = {}): NumNumResult {
  const assignments = new Map<string, string>();
  const conflicts: NumNumConflict[] = [];
  const nestingWarnings: NestingWarning[] = [];
  const conflictIds = new Set<string>();
  const conflict = (item: Item, code: NumNumConflictCode, vars: Record<string, string> = {}, suggested?: string) => {
    if (conflictIds.has(`${item.node.id}\n${code}`)) return;
    conflictIds.add(`${item.node.id}\n${code}`);
    conflicts.push({ id: item.node.id, name: item.node.name, number: item.node.number, code, vars, ...(suggested ? { suggested } : {}) });
  };

  // A. The project.
  const project = findProject(root, options.start);
  const tree = buildItems(root, null);
  if (!project) {
    conflict(tree, "noProject");
    return { project: null, assignments, conflicts, nestingWarnings, remainingProblems: workOrderCatalogProblems(root) };
  }
  const projectAa = Number(project.slice(0, 2));

  // B. What each item is. Every number in the tree is taken (one item each).
  // Default "empty": a wrong number is a conflict. TODO: mode "renumber" (wrong numbers replaced).
  const used = new Map<string, string>(); // number → item id
  const taken = new Set([...(options.taken ?? [])].map((n) => n.trim()));
  /** Whether a number can't be given out: an item has it, or it's taken. */
  const isUsed = (number: string) => used.has(number) || taken.has(number);
  walk(tree, (item) => {
    const text = item.node.number.trim();
    if (!text) return;
    const p = parseNum(text);
    if (!p) {
      item.status = "conflict";
      conflict(item, "notNumber");
      return;
    }
    if (p.aa < projectAa) {
      item.status = "old"; // reused from an earlier year: left as it is
      item.num = p;
      return;
    }
    if (p.aabb !== project) {
      item.status = "conflict";
      conflict(item, "wrongProject", { project, actual: p.aabb });
      return;
    }
    const owner = used.get(p.text);
    if (owner !== undefined && owner !== item.node.id) {
      item.status = "conflict";
      conflict(item, "duplicate", { number: p.text });
      return;
    }
    used.set(p.text, item.node.id);
    item.status = "fixed";
    item.num = p;
  });

  // C. Bottom-up: a free assembly takes the number its fixed insides imply.
  const implied = (item: Item): string | null => {
    if (item.status === "old") return null;
    // The insides first (a numbered assembly can hold free ones with numbered parts).
    const inside = item.children.map((c) => ({
      c,
      own: c.status === "old" ? null : c.node.isAssembly ? implied(c) : c.status === "fixed" ? c.num!.text : null,
    }));
    if (item.status === "fixed") return item.num!.text;
    if (!item.node.isAssembly || item.status !== "free") return null;
    const votes: { from: Item; number: string }[] = [];
    for (const { c, own } of inside) {
      // An earlier year's item says nothing about this one.
      const p = own ? parseNum(own) : null;
      const up = p ? impliedParent(p, c.node.isAssembly) : null;
      if (up) votes.push({ from: c, number: up });
    }
    if (votes.length === 0) return null;
    // The first item's number wins; the others are conflicts (Onshape's order).
    // TODO(open question): let the majority win, or ask which one?
    const winner = votes[0].number;
    for (const v of votes) if (v.number !== winner) conflict(v.from, "differentParents", { implied: v.number, parent: winner });
    if (used.has(winner) && used.get(winner) !== item.node.id) {
      conflict(item, "duplicate", { number: winner });
      return null;
    }
    item.num = parseNum(winner);
    used.set(winner, item.node.id);
    assignments.set(item.node.id, winner);
    return winner;
  };
  implied(tree);

  // The top without a number or insides that imply one: the whole project.
  // The top without a number or insides that imply one: the main assembly the
  // start names (AABB-C000), else the whole project (AABB-0000).
  if (!tree.num && tree.status === "free") {
    const start = options.start?.trim() ?? "";
    const top = START_FORMAT.test(start) && start.slice(0, 4) === project ? `${start}000` : `${project}-0000`;
    tree.num = parseNum(top);
    used.set(top, tree.node.id);
    assignments.set(tree.node.id, top);
  }
  // The top may be an assembly at any level (the panel's rule), but its number must end in 0.
  if (tree.num && tree.status === "fixed" && tree.num.digits[3] !== 0) {
    tree.status = "conflict";
    conflict(tree, "doesNotFit", { number: tree.num.text, parent: "" });
  }

  // D. Top-down: each assembly's sub-assemblies, then its parts.
  // The same item used in several assemblies is numbered at its first use.
  // Default: one number, under its first place in Onshape's order.
  const done = new Set<string>();
  const give = (item: Item, number: string) => {
    item.num = parseNum(number);
    used.set(number, item.node.id);
    assignments.set(item.node.id, number);
  };

  const numberInside = (a: Item) => {
    if (!a.num || a.status === "old" || a.status === "conflict" || done.has(a.node.id)) return;
    done.add(a.node.id);
    const self = a.num;
    const level = levelOf(self);
    const subs = a.children.filter((c) => c.node.isAssembly);
    const parts = a.children.filter((c) => !c.node.isAssembly);

    // Sub-assemblies: one level down, inside this one's range.
    if (subs.length > 0 && level >= 3) {
      for (const s of subs) if (s.status !== "old") nestingWarnings.push({ id: s.node.id, code: "tooDeep", path: s.path, parent: self.text });
    } else {
      const digitsTaken = new Set<number>();
      for (const s of subs) {
        if (!s.num || s.status === "old") continue;
        const fits = levelOf(s.num) === level + 1 && s.num.digits[3] === 0 && inRange(self, level, [], s.num);
        if (fits) digitsTaken.add(s.num.digits[level]);
        else if (s.status === "fixed") conflict(s, "doesNotFit", { number: s.num.text, parent: self.text });
      }
      for (const s of subs) {
        if (s.num || s.status !== "free" || assignments.has(s.node.id)) continue;
        const digit = [1, 2, 3, 4, 5, 6, 7, 8, 9].find((x) => !digitsTaken.has(x) && !isUsed(withDigit(self, level, x)));
        if (digit === undefined) {
          nestingWarnings.push({ id: s.node.id, code: "noAssemblyDigit", path: s.path, parent: self.text });
          continue;
        }
        digitsTaken.add(digit);
        give(s, withDigit(self, level, digit));
      }
    }

    // Parts: in this assembly's own numbers, outside its sub-assemblies'.
    const siblingEs = a.parent?.children.filter((c) => c.node.isAssembly && c.num && levelOf(c.num) === 3).map((c) => c.num!.digits[2]) ?? [];
    const subNums = subs.filter((s) => s.num && s.status !== "old").map((s) => s.num!);
    const subEs = subNums.filter((n) => levelOf(n) === 3).map((n) => n.digits[2]);
    const ownRange = (n: Num) => inRange(self, level, siblingEs, n) && !subNums.some((s) => levelOf(s) === level + 1 && inRange(s, level + 1, subEs, n));
    for (const p of parts) {
      if (!p.num || p.status !== "fixed") continue;
      // A project-wide part (AABB-0001…0009) fits in any assembly (the user's rule, 2026-12-22).
      if (p.num.digits[3] === 0 || (!ownRange(p.num) && !isProjectWidePart(p.num))) conflict(p, "doesNotFit", { number: p.num.text, parent: self.text }, nextPartNumber(self, ownRange, isUsed));
    }
    for (const p of parts) {
      if (p.num || p.status !== "free" || assignments.has(p.node.id)) continue;
      const number = nextPartNumber(self, ownRange, isUsed);
      if (!number) {
        nestingWarnings.push({ id: p.node.id, code: "noPartNumber", path: p.path, parent: self.text });
        continue;
      }
      give(p, number);
    }

    for (const s of subs) numberInside(s);
  };
  numberInside(tree);

  // The result must follow the same rules as everything else.
  const remainingProblems = workOrderCatalogProblems(applyNumbers(root, assignments));
  // TODO: in tests (and maybe in the UI), treat a remaining problem on an item
  // NumNum numbered itself as a bug in NumNum.
  return { project, assignments, conflicts, nestingWarnings, remainingProblems };
}

/** `a`'s number with digit `level` (0-based: C, D, E) set to `digit`: a sub-assembly one level down. */
function withDigit(a: Num, level: number, digit: number): string {
  const d = [...a.digits];
  d[level] = digit;
  return format(a.aabb, d);
}

/** The lowest free part number in `a`'s own range (not ending in 0), or null when there's none. */
function nextPartNumber(a: Num, ownRange: (n: Num) => boolean, isUsed: (number: string) => boolean): string | undefined {
  // Default: Onshape's order (the order of the tree), assemblies before parts.
  for (let i = 1; i < 10000; i++) {
    if (i % 10 === 0) continue;
    const text = `${a.aabb}-${String(i).padStart(4, "0")}`;
    if (isUsed(text)) continue;
    const n = parseNum(text)!;
    if (ownRange(n)) return text;
  }
  return undefined;
}

/** The tree with the new numbers in it (a copy). */
export function applyNumbers(root: CatalogNode, numbers: ReadonlyMap<string, string>): CatalogNode {
  const copy = (n: CatalogNode): CatalogNode => ({ ...n, number: numbers.get(n.id) ?? n.number, children: n.children.map(copy) });
  return copy(root);
}

// ---------------------------------------------------------------------------
// The conflict dialog: the number the user typed
// ---------------------------------------------------------------------------

export type ManualNumberResult =
  | { ok: true; number: string }
  | { ok: false; code: "format" }
  | { ok: false; code: "rules"; problems: CatalogProblem[] };

/**
 * Checks a number typed for item `id` in the conflict dialog: the format, then
 * every catalog rule (as the panel applies them), on the tree with NumNum's other numbers (`assignments`)
 * and this one. Only problems about this item (or a duplicate of its number)
 * count; the rest of the tree's problems are shown elsewhere.
 * TODO: the UI adds an accepted number to `assignments` and runs numNum again
 * (the items under it may move), or keeps it fixed and re-checks only.
 */
export function validateManualNumber(root: CatalogNode, id: string, typed: string, assignments: ReadonlyMap<string, string> = new Map()): ManualNumberResult {
  const number = typed.trim();
  if (!CATALOG_NUMBER_FORMAT.test(number)) return { ok: false, code: "format" };
  const tree = applyNumbers(root, new Map([...assignments, [id, number]]));
  const problems = workOrderCatalogProblems(tree).filter((p) => p.id === id);
  return problems.length === 0 ? { ok: true, number } : { ok: false, code: "rules", problems };
}

// TODO(open questions, local/NUMNUM.md):
// - Apply: the numbers become normal unsaved edits (Undo works) and are saved on
//   Publish; written to Onshape at once, or only on Publish?
// - For everyone since 2026-12-22 (the user's rule), as a demo; the server
//   checks its numbers like typed ones on Publish BOM.
