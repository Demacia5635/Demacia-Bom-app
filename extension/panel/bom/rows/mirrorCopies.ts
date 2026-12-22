/**
 * Mirrored copies of bought parts (the user's rules, 2026-12-08). A modeler
 * sometimes mirrors a bought part, or a whole bought kit, instead of placing
 * it again: Onshape then lists "Kraken X44-Mirrored", a made part of its own.
 * The panel asks whether each one is the same as the bought original, and
 * remembers the answer for the opened top assembly, team-wide (Serv's
 * mirrorAnswers). Nothing changes in Onshape.
 *
 * What is asked:
 * - A mirrored row: a part not inside a bought kit whose name, with a
 *   trailing "Mirrored" / "Mirror" taken off (mirrorBase), is the name of a
 *   bought item, in another row. Names compared trimmed, inner spaces
 *   collapsed, case ignored. Nothing else is looked at (the user's rule:
 *   no rules for how other teams model their parts), except:
 * - A plain same name (no Mirrored marker) pairs only when both parts have
 *   the same shape (their geometryHash fingerprints, read from Onshape:
 *   mirrorShapeRows; the user's rule, 2026-12-13, after a thin rod and a
 *   cylinder both called "Part 1" were paired). An unknown shape on either
 *   side: no question. A sub-assembly needs the marker (it has no shape).
 * - Bought (the original only): Standard Content, Standard or Purchased (a
 *   vendor part is Purchased: vendorPurchased.ts), or inside a bought kit. Where it comes from doesn't matter.
 * - Kits first: the mirrored rows under one parent that are, exactly, every
 *   inside part of a bought kit (same names, same quantities). "Are these the
 *   same assembly as K?" Otherwise each part is asked on its own.
 * - Parts: "Is M the same part as O?", O a bought part (never a kit). A name
 *   that is both a kit's and a part's inside it (a Kraken kit holding the
 *   Kraken motor) pairs with the part.
 *
 * The answers:
 * - Kit, yes: the mirrored rows go, and the parent has one more of the kit
 *   (its insides read-only, like the kit).
 * - Part, yes: one part with the original's record, quantities added
 *   (combineByGroup), checked and published like the original.
 * - No: never asked again for that pair; after a kit's No its parts are asked
 *   one by one.
 * - Not answered yet: the mirrored rows are left out of the problem list.
 *
 * Mirrored sub-assemblies and "<bought name>-Mirrored = bought" (the user's
 * rules, 2026-12-13):
 * - A part or sub-assembly whose name carries the Mirrored marker and whose
 *   name without it is a bought item's is marked standard on load
 *   (markMirroredBought): an unpublished change, which can be unticked. A
 *   plain same name never is.
 * - A sub-assembly so named after a bought kit is asked about as a kit: "Is it
 *   the same assembly as K?" Yes: each use of it becomes one more K (its
 *   insides go with it); No: it stays its own bought kit.
 */
import type AssemblyBomRow from "../models/assemblyBomRow";
import { configTag } from "../models/onshapeKeys";
import { combineByGroup } from "./copyRows";
import { changedFields, rowsInsideBought } from "./rowRules";
import { isBoughtRow } from "./partType";

export type MirrorKind = "part" | "kit";

/** An answer as saved (Serv's mirrorAnswers). */
export interface MirrorAnswer {
  kind: MirrorKind;
  /** A part: its itemKeyOf. A kit: kitMirroredKey. */
  mirrored: string;
  /** The bought part's or kit's itemKeyOf. */
  original: string;
  same: boolean;
  by?: string;
  at?: string;
}

export interface MirrorCandidate {
  kind: MirrorKind;
  /** A part: its rows (one per use). A kit: the mirrored parts under `parentId`, one row each. */
  mirrored: AssemblyBomRow[];
  /** The bought part, or the bought kit. */
  original: AssemblyBomRow;
  /** A kit: the parent the mirrored parts are under ("" for the top). */
  parentId: string;
  mirroredKey: string;
  originalKey: string;
  /** The saved answer; undefined until answered. */
  same?: boolean;
}

const MIRROR_SUFFIX = /[\s_\-(]*mirror(?:ed)?\)?\s*$/i;

const norm = (name: unknown): string => String(name ?? "").trim().replace(/\s+/g, " ").toLowerCase();

/** Whether the name ends in the Mirrored marker ("-Mirrored", " (Mirrored)", "_Mirror"...) after something else. */
export const hasMirrorMarker = (name: unknown): boolean => MIRROR_SUFFIX.test(String(name ?? "")) && mirrorBase(name) !== "";

/** The name with a trailing "Mirrored" or "Mirror" taken off ("-Mirrored", "_Mirrored", " (Mirrored)"...), normalised. */
export const mirrorBase = (name: unknown): string => norm(String(name ?? "").replace(MIRROR_SUFFIX, ""));

/**
 * An item, the same wherever it's used and whatever the workspace or version:
 * "document/element/part" plus the configuration tag. Assemblies use their
 * BOM ID as the part.
 */
export const itemKeyOf = (row: AssemblyBomRow): string =>
  `${keySafe(row.documentID)}/${keySafe(row.elementID)}/${keySafe(row.entityID)}${configTag(row.configuration)}`;

/**
 * The server takes keys of 1-2000 characters from [A-Za-z0-9_/,:.-]: any other
 * character (an Onshape ID could have one) is written ":" + its code in hex,
 * and "/", "," and ":" too, which the keys use themselves.
 */
const keySafe = (id: unknown): string => String(id ?? "").replace(/[^A-Za-z0-9_.-]/g, (c) => `:${c.charCodeAt(0).toString(16)}:`);

/** The server's longest key. */
export const MAX_KEY_LENGTH = 2000;

/** A kit's mirrored parts as one key: their keys, sorted, joined by ","; a hash ("h:" + configTag's FNV-1a) when that's too long. */
export function kitMirroredKey(rows: AssemblyBomRow[]): string {
  const joined = rows.map(itemKeyOf).sort().join(",");
  return joined.length <= MAX_KEY_LENGTH ? joined : `h:${configTag(joined).slice(2)}${joined.length.toString(16)}`;
}

const answerKey = (kind: MirrorKind, mirrored: string, original: string) => `${kind}\n${mirrored}\n${original}`;

/** One question (and its answer), as a string. */
export const mirrorQuestionKey = (c: Pick<MirrorCandidate, "kind" | "mirroredKey" | "originalKey">): string => answerKey(c.kind, c.mirroredKey, c.originalKey);

const isBoughtItself = (r: AssemblyBomRow) => isBoughtRow(r);

const quantityOf = (r: AssemblyBomRow) => Number(r.quantity) || 1;

/** Each id once, in tree order (the first use). */
const firstUses = (rows: AssemblyBomRow[]) => [...new Map(rows.map((r) => [r.id, r] as const).reverse()).values()].reverse();

/**
 * Every mirrored copy in `rows` with its original, kits first, then parts, in
 * tree order, each with its saved answer from `answers`.
 */
export function findMirrorCandidates(
  rows: AssemblyBomRow[],
  answers: readonly MirrorAnswer[],
  /** Shape fingerprints by row id ("" unknown), for same names without the marker (mirrorShapeRows). */
  shapes: MirrorShapes = new Map()
): MirrorCandidate[] {
  // A copy and an original pair by the marker, or by the same shape (a plain same name).
  const pairs = (m: AssemblyBomRow, o: AssemblyBomRow) => hasMirrorMarker(m.name) || sameShape(shapes, m, o);
  const saved = new Map(answers.map((a) => [answerKey(a.kind, a.mirrored, a.original), a.same]));
  const inside = rowsInsideBought(rows);
  const insideIds = new Set([...inside].map((r) => r.id));

  const boughtParts = firstUses(rows.filter((r) => !r.isAssembly && (isBoughtItself(r) || insideIds.has(r.id))));
  const kits = firstUses(rows.filter((r) => r.isAssembly && isBoughtItself(r)));
  const boughtNames = new Set([...boughtParts, ...kits].map((r) => norm(r.name)).filter(Boolean));

  // The original of a name: the first bought part with it (tree order).
  const originalOf = (base: string) => boughtParts.find((o) => norm(o.name) === base);
  // A mirrored row: a part used outside the bought kits (their insides are read-only), named after a
  // bought item, that isn't that item's original itself.
  const isMirrored = (r: AssemblyBomRow) =>
    !r.isAssembly && !inside.has(r) && boughtNames.has(mirrorBase(r.name)) && originalOf(mirrorBase(r.name))?.id !== r.id;
  const mirroredRows = rows.filter(isMirrored);

  const kitCandidates: MirrorCandidate[] = [];

  // Sub-assemblies named after a bought kit (another item): each asked about once, with all its uses.
  const kitOf = (base: string) => kits.find((k) => norm(k.name) === base);
  const mirroredKits = rows.filter(
    (r) => r.isAssembly && !inside.has(r) && hasMirrorMarker(r.name) && kitOf(mirrorBase(r.name)) !== undefined && kitOf(mirrorBase(r.name))!.id !== r.id
  );
  for (const first of firstUses(mirroredKits)) {
    const kit = kitOf(mirrorBase(first.name))!;
    const mirroredKey = itemKeyOf(first);
    const originalKey = itemKeyOf(kit);
    const same = saved.get(answerKey("kit", mirroredKey, originalKey));
    kitCandidates.push({ kind: "kit", mirrored: mirroredKits.filter((r) => r.id === first.id), original: kit, parentId: first.parentId ?? "", mirroredKey, originalKey, same });
  }
  if (mirroredRows.length === 0) return kitCandidates;

  /** Mirrored rows a kit question holds (unanswered, or answered yes): not asked as parts. */
  const heldByKit = new Set<AssemblyBomRow>();

  const children = (kitId: string) => firstUses(rows.filter((r) => r.parentId === kitId));
  const parents = [...new Set(mirroredRows.map((r) => r.parentId ?? ""))];
  for (const parentId of parents) {
    let pool = mirroredRows.filter((r) => (r.parentId ?? "") === parentId);
    for (const kit of kits) {
      const insides = children(kit.id);
      if (insides.length === 0 || insides.some((c) => c.isAssembly)) continue;
      // The same kit may be mirrored more than once under one parent.
      for (;;) {
        const taken: AssemblyBomRow[] = [];
        for (const c of insides) {
          const match = pool.find((m) => !taken.includes(m) && mirrorBase(m.name) === norm(c.name) && quantityOf(m) === quantityOf(c) && pairs(m, c));
          if (!match) break;
          taken.push(match);
        }
        if (taken.length !== insides.length) break;
        // A name that is the kit's and a part's inside it: the part question (the user's rule 4).
        if (taken.length === 1 && mirrorBase(taken[0].name) === norm(kit.name)) break;
        const mirroredKey = kitMirroredKey(taken);
        const originalKey = itemKeyOf(kit);
        const same = saved.get(answerKey("kit", mirroredKey, originalKey));
        kitCandidates.push({ kind: "kit", mirrored: taken, original: kit, parentId, mirroredKey, originalKey, same });
        if (same !== false) for (const m of taken) heldByKit.add(m);
        pool = pool.filter((m) => !taken.includes(m));
      }
    }
  }

  // Parts: each mirrored item once, with all its uses (those not held by a kit question).
  const partCandidates: MirrorCandidate[] = [];
  const free = mirroredRows.filter((r) => !heldByKit.has(r));
  for (const first of firstUses(free)) {
    const original = originalOf(mirrorBase(first.name));
    if (!original || !pairs(first, original)) continue;
    const mirroredKey = itemKeyOf(first);
    const originalKey = itemKeyOf(original);
    const same = saved.get(answerKey("part", mirroredKey, originalKey));
    partCandidates.push({ kind: "part", mirrored: free.filter((r) => r.id === first.id), original, parentId: first.parentId ?? "", mirroredKey, originalKey, same });
  }
  return [...kitCandidates, ...partCandidates];
}

/** Shape fingerprints by row id (geometryHash.ts); "" when it couldn't be read. */
export type MirrorShapes = ReadonlyMap<string, string>;

/** Both shapes known and the same. */
const sameShape = (shapes: MirrorShapes, a: AssemblyBomRow, b: AssemblyBomRow): boolean => {
  const shape = shapes.get(a.id);
  return !!shape && shape === shapes.get(b.id);
};

/**
 * The parts whose shapes findMirrorCandidates needs: each part named like a
 * bought part (another row) without the Mirrored marker, outside the bought
 * kits, and the bought parts with those names. Each once; none when there
 * are no such names.
 */
export function mirrorShapeRows(rows: AssemblyBomRow[]): AssemblyBomRow[] {
  const inside = rowsInsideBought(rows);
  const insideIds = new Set([...inside].map((r) => r.id));
  const bought = rows.filter((r) => !r.isAssembly && (isBoughtItself(r) || insideIds.has(r.id)));
  const plain = rows.filter(
    (r) => !r.isAssembly && !inside.has(r) && !hasMirrorMarker(r.name) && bought.some((o) => o.id !== r.id && norm(o.name) !== "" && norm(o.name) === norm(r.name))
  );
  if (plain.length === 0) return [];
  const names = new Set(plain.map((r) => norm(r.name)));
  return firstUses([...plain, ...bought.filter((o) => names.has(norm(o.name)))]);
}

/** The questions still open, in the order they're asked (kits first). */
export const openMirrorQuestions = (candidates: MirrorCandidate[]): MirrorCandidate[] => candidates.filter((c) => c.same === undefined);

/**
 * The open questions in the order they're shown: `focus` first (an answer
 * just taken back with Undo), then the rest in order, those skipped last (in
 * the order they were skipped).
 */
export function orderMirrorQuestions(open: MirrorCandidate[], skipped: readonly string[], focus: string | null): MirrorCandidate[] {
  const rank = (c: MirrorCandidate) => {
    const key = mirrorQuestionKey(c);
    if (key === focus) return -1;
    const at = skipped.indexOf(key);
    return at < 0 ? 0 : 1 + at;
  };
  // Array sort is stable: ties keep their order.
  return [...open].sort((a, b) => rank(a) - rank(b));
}

/** Rows of mirrored copies not answered yet: left out of the problem list until they are. */
export function unansweredMirrorRows(candidates: MirrorCandidate[]): Set<AssemblyBomRow> {
  return new Set(openMirrorQuestions(candidates).flatMap((c) => c.mirrored));
}

/**
 * `rows` with the answered yeses applied: a kit's mirrored rows replaced by
 * one more of the kit under that parent; a part's rows combined with the
 * original (its record, quantities added). The same array when there are none.
 */
export function applyMirrorAnswers(rows: AssemblyBomRow[], candidates: MirrorCandidate[], retrack: (row: AssemblyBomRow) => AssemblyBomRow): AssemblyBomRow[] {
  const yes = candidates.filter((c) => c.same === true);
  if (yes.length === 0) return rows;
  let out = rows;
  // Rows a Yes changed carry its question (mirrorMerged), so a Yes taken back can be noticed (mergedWithoutYes).
  const tag = (r: AssemblyBomRow, c: MirrorCandidate): AssemblyBomRow => ({ ...r, mirrorMerged: [...new Set([...(r.mirrorMerged ?? []), mirrorQuestionKey(c)])] });

  for (const kit of yes.filter((c) => c.kind === "kit" && c.mirrored[0]?.isAssembly)) {
    const before = new Set(out);
    out = replaceAssembly(out, kit.mirrored[0], kit.original).map((r) => (before.has(r) ? r : tag(r, kit)));
  }

  for (const kit of yes.filter((c) => c.kind === "kit" && !c.mirrored[0]?.isAssembly)) {
    const parent = kit.parentId || null;
    const ids = new Set(kit.mirrored.map((m) => m.id));
    const gone = new Set(out.filter((r) => (r.parentId ?? null) === parent && ids.has(r.id)));
    const at = out.findIndex((r) => gone.has(r));
    if (at < 0) continue;
    const existing = out.findIndex((r) => r.id === kit.original.id && (r.parentId ?? null) === parent);
    if (existing >= 0) {
      out = out.map((r, i) => (i === existing ? tag({ ...r, quantity: quantityOf(r) + 1 }, kit) : r)).filter((r) => !gone.has(r));
    } else {
      const added: AssemblyBomRow = tag({ ...kit.original, parentId: parent, quantity: 1, isExpanded: false, copies: undefined }, kit);
      out = [...out.slice(0, at), added, ...out.slice(at)].filter((r) => !gone.has(r));
    }
  }

  const parts = yes.filter((c) => c.kind === "part");
  if (parts.length === 0) return out;
  const groupById = new Map<string, string>();
  const recordByGroup = new Map<string, AssemblyBomRow>();
  for (const c of parts) {
    groupById.set(c.original.id, c.original.id);
    for (const m of c.mirrored) groupById.set(m.id, c.original.id);
    recordByGroup.set(c.original.id, c.original);
  }
  // Only the original's own rows and the mirrored copies; a row already combined keeps its own record.
  const groupOf = (r: AssemblyBomRow) => (r.isAssembly ? undefined : groupById.get(r.id));
  const combined = combineByGroup(out, groupOf, (key, items) => recordByGroup.get(key) ?? items[0], retrack);
  // The rows holding a copy now (the original's, with the copy among its copies).
  return combined.map((r) => {
    const merged = parts.filter((c) => c.original.id === r.id && r.copies?.some((m) => c.mirrored.some((x) => x.id === m.id)));
    return merged.reduce(tag, r);
  });
}

/**
 * Whether `rows` (e.g. the saved copy of the tree) hold a merge whose Yes isn't
 * among `answers` any more (taken back here or by a teammate): then the BOM is
 * read again, so the copy shows on its own row (the user's rule: separate
 * until a Yes).
 */
export function mergedWithoutYes(rows: AssemblyBomRow[], answers: readonly MirrorAnswer[]): boolean {
  const yes = new Set(answers.filter((a) => a.same).map((a) => answerKey(a.kind, a.mirrored, a.original)));
  return rows.some((r) => r.mirrorMerged?.some((k) => !yes.has(k)));
}

/**
 * Every use of the sub-assembly `gone` becomes a use of `kit` (its quantity
 * added to a use of `kit` already under that parent), and its contents go
 * with it (sub-assemblies inside that aren't used anywhere else too).
 */
function replaceAssembly(rows: AssemblyBomRow[], gone: AssemblyBomRow, kit: AssemblyBomRow): AssemblyBomRow[] {
  let out: AssemblyBomRow[] = [];
  for (const r of rows) {
    if (r.id !== gone.id) {
      out.push(r);
      continue;
    }
    const parent = r.parentId ?? null;
    const existing = out.findIndex((o) => o.id === kit.id && (o.parentId ?? null) === parent);
    if (existing >= 0) out[existing] = { ...out[existing], quantity: quantityOf(out[existing]) + quantityOf(r) };
    else out.push({ ...kit, parentId: parent, quantity: quantityOf(r), isExpanded: false, copies: undefined });
  }
  // Its contents, and the contents of sub-assemblies only used in there.
  const removed = new Set([gone.id]);
  for (let changed = true; changed; ) {
    changed = false;
    const dropped = out.filter((r) => r.parentId && removed.has(r.parentId));
    if (dropped.length === 0) break;
    out = out.filter((r) => !(r.parentId && removed.has(r.parentId)));
    for (const d of dropped) {
      if (d.isAssembly && !removed.has(d.id) && !out.some((r) => r.id === d.id)) {
        removed.add(d.id);
        changed = true;
      }
    }
  }
  return out;
}

/**
 * On load: parts and sub-assemblies whose name is a bought item's with the
 * Mirrored marker are set to Standard (an unpublished change, which can be
 * changed; `partTypeFromMirror` says why, on hover). Not when a Part type was
 * already saved for it (someone picked one: theirs stays); an old saved tick
 * (no type saved, read as Purchased) is turned into Standard, as the server's
 * rule expects (shared/util/parts/partType.ts). Sub-assemblies
 * first, so the insides of a mirrored kit are left as its insides. The same
 * array when there's nothing to mark.
 */
export function markMirroredBought(rows: AssemblyBomRow[]): AssemblyBomRow[] {
  const mark = (list: AssemblyBomRow[], assemblies: boolean): AssemblyBomRow[] => {
    const inside = rowsInsideBought(list);
    const insideIds = new Set([...inside].map((r) => r.id));
    const bought = list.filter((r) => isBoughtItself(r) || (!r.isAssembly && insideIds.has(r.id)));
    const boughtNames = new Set(bought.map((r) => norm(r.name)).filter(Boolean));
    const ids = new Set(
      list
        .filter(
          (r) =>
            r.isAssembly === assemblies &&
            r.partTypeSaved === undefined &&
            (!isBoughtItself(r) || (r.partType === "purchased" && !r.isStandardContent)) &&
            !inside.has(r) &&
            hasMirrorMarker(r.name) &&
            boughtNames.has(mirrorBase(r.name))
        )
        .map((r) => r.id)
    );
    if (ids.size === 0) return list;
    return list.map((r) => {
      if (!ids.has(r.id)) return r;
      const marked: AssemblyBomRow = { ...r, partType: "standard", partTypeFromMirror: true };
      return { ...marked, modified: changedFields(marked, marked.baseline ?? marked.loaded) };
    });
  };
  return mark(mark(rows, true), false);
}

/*
 * The Part type of a mirrored copy and its original is one choice (the
 * user's rule, 2026-12-22: "the tick marks the other one as well"):
 * changing it on either changes it on the other, in the same edit (one undo
 * step), and Publish saves it on both. A saved Part type is kept on later
 * loads (markMirroredBought only marks items with none saved).
 *
 * Paired by name, as markMirroredBought: a copy's name with the Mirrored
 * marker taken off (mirrorBase) is the original's name. A plain same name
 * (no marker) isn't linked. Only rows in the loaded tree are linked: an
 * original that isn't in this assembly isn't changed (it's published from
 * its own assembly). Rows whose Part type can't be picked (Standard Content,
 * the insides of a bought kit) are left as they are.
 */

/** The rows linked to `row` as its mirrored copy or its original (never itself). */
export function mirrorPartners(rows: AssemblyBomRow[], row: AssemblyBomRow): AssemblyBomRow[] {
  if (hasMirrorMarker(row.name)) {
    const base = mirrorBase(row.name);
    return rows.filter((r) => r.id !== row.id && !hasMirrorMarker(r.name) && norm(r.name) === base);
  }
  const name = norm(row.name);
  if (!name) return [];
  return rows.filter((r) => r.id !== row.id && hasMirrorMarker(r.name) && mirrorBase(r.name) === name);
}

/** By row ID: the names of the rows whose Part type changes with it (for the cell's hover note). */
export function mirrorPartnerNames(rows: AssemblyBomRow[]): Map<string, string[]> {
  const byId = new Map<string, string[]>();
  for (const row of rows) {
    if (byId.has(row.id)) continue;
    const names = [...new Set(mirrorPartners(rows, row).map((r) => String(r.name ?? "")))];
    if (names.length > 0) byId.set(row.id, names);
  }
  return byId;
}

/**
 * After an edit: every row whose Part type changed gives its new Part type to
 * its partners (mirrorPartners) that can take it. Returns the rows (the same
 * array when nothing was linked) and the partner sub-assemblies that stopped
 * being bought (their insides need loading, as for a direct edit).
 */
export function linkMirroredPartTypes(
  before: AssemblyBomRow[],
  after: AssemblyBomRow[],
  canPick: (row: AssemblyBomRow) => boolean
): { rows: AssemblyBomRow[]; unmarkedNow: AssemblyBomRow[] } {
  const was = new Map(before.map((r) => [r.id, r]));
  const set = new Map<string, AssemblyBomRow["partType"]>();
  const changed = after.filter((r) => {
    const prev = was.get(r.id);
    return !!prev && prev.partType !== r.partType;
  });
  for (const row of changed) {
    for (const partner of mirrorPartners(after, row)) {
      if (set.has(partner.id) || changed.some((c) => c.id === partner.id) || !canPick(partner)) continue;
      if (partner.partType !== row.partType) set.set(partner.id, row.partType);
    }
  }
  if (set.size === 0) return { rows: after, unmarkedNow: [] };
  const unmarkedNow: AssemblyBomRow[] = [];
  const rows = after.map((r) => {
    if (!set.has(r.id)) return r;
    // Chosen now (with its partner), not the load's automatic mark.
    const next: AssemblyBomRow = { ...r, partType: set.get(r.id), partTypeFromMirror: undefined, partTypeFromVendor: undefined };
    if (next.isAssembly && isBoughtRow(r) && !isBoughtRow(next) && !unmarkedNow.some((u) => u.id === r.id)) unmarkedNow.push(next);
    return { ...next, modified: changedFields(next, next.baseline ?? next.loaded) };
  });
  return { rows, unmarkedNow };
}
