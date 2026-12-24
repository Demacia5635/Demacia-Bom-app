/**
 * Part Studio card edits not published yet, kept in this browser so they
 * carry over (the user's decision, 2026-12-24): the assembly page (opened
 * fresh or from its saved copy) and the Part Studio page (opened again) both
 * put them back, marked as edits, so Publish BOM / Publish to BOM saves them.
 *
 * One draft per part, keyed by document / element / part ID / configuration
 * (not the workspace or version: an assembly may list the part from either).
 * Each field keeps the time it was edited: the newest edit wins, and an
 * assembly's own unpublished edit beats an older draft. A draft is cleared
 * when the part is published or its edit is reverted on either page, and
 * expires after 30 days. Catalog numbers aren't kept: they go to Onshape at
 * once (partStudio/onshapeNumbers.ts).
 */
import type AssemblyBomRow from "../models/assemblyBomRow";
import { applyTableEdit } from "./tableEdit";
import { EDITABLE_FIELDS } from "./rowRules";
import { isPartType } from "./partType";

const PREFIX = "demacia-card-draft:";
/** Drafts older than this are dropped (the user's rule: about 30 days). */
export const DRAFT_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
/** The fields a draft keeps: the card's edits, not the catalog number. */
const DRAFT_FIELDS = EDITABLE_FIELDS.filter((f) => f !== "catalogNumber");

type DraftValue = string | number | boolean;

/** Longest text a draft keeps for a field (a longer one is dropped, not cut). */
const MAX_TEXT = 500;
/** How far ahead of this computer's clock an edit time may be (a clock change): anything later is dropped. */
const CLOCK_SLACK_MS = 60 * 1000;

/**
 * Whether a stored value fits its field: anything else in localStorage (an
 * object, a list, a huge text) is dropped, never put on a row or published.
 */
function validValue(field: string, v: unknown): v is DraftValue {
  switch (field) {
    case "price":
      return typeof v === "number" && Number.isFinite(v);
    case "wantStl":
    case "wantParasolid":
      return typeof v === "boolean";
    case "partType":
      return typeof v === "string" && isPartType(v);
    default:
      return typeof v === "string" && v.length <= MAX_TEXT;
  }
}
interface Draft {
  /** By field: the value and when it was edited (ms). */
  fields: Record<string, { v: DraftValue; at: number }>;
}

/** The part's draft key ("" for sub-assemblies and Standard Content, which have none). */
export function draftKeyOf(row: Pick<AssemblyBomRow, "isAssembly" | "isStandardContent" | "documentID" | "elementID" | "entityID" | "configuration">): string {
  if (row.isAssembly || row.isStandardContent || !row.documentID || !row.elementID || !row.entityID) return "";
  const configuration = String(row.configuration ?? "").trim();
  return `${PREFIX}${row.documentID}/${row.elementID}/${row.entityID}/${configuration === "default" ? "" : configuration}`;
}

function storage(): Storage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

function readDraft(key: string, now: number): Draft | null {
  const store = storage();
  if (!store || !key) return null;
  try {
    const raw = store.getItem(key);
    if (!raw) return null;
    const draft = JSON.parse(raw) as Draft;
    if (!draft || typeof draft !== "object" || !draft.fields || typeof draft.fields !== "object") {
      store.removeItem(key); // not a draft
      return null;
    }
    // Expired, unknown, wrongly typed or future-dated fields go; a draft left with none is removed.
    const fields = Object.fromEntries(
      Object.entries(draft.fields).filter(([f, e]) => {
        if (!DRAFT_FIELDS.includes(f) || !e || typeof e !== "object") return false;
        const at = e.at;
        return typeof at === "number" && Number.isFinite(at) && at <= now + CLOCK_SLACK_MS && now - at <= DRAFT_MAX_AGE_MS && validValue(f, e.v);
      })
    );
    if (Object.keys(fields).length === 0) {
      store.removeItem(key);
      return null;
    }
    return { fields };
  } catch {
    // Not JSON: it can never be read, so it goes.
    try {
      store.removeItem(key);
    } catch {
      /* storage blocked */
    }
    return null;
  }
}

/**
 * Removes expired or broken drafts, also of parts never opened again. Once
 * per page (applyCardDrafts runs it on the first load).
 */
export function sweepCardDrafts(now: number = Date.now()): void {
  const store = storage();
  if (!store) return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < store.length; i++) {
      const k = store.key(i);
      if (k?.startsWith(PREFIX)) keys.push(k);
    }
    for (const k of keys) {
      const draft = readDraft(k, now); // removes it when nothing valid is left
      if (draft) writeDraft(k, draft); // keeps only the valid fields
    }
  } catch {
    /* storage blocked: nothing to sweep */
  }
}
let swept = false;

function writeDraft(key: string, draft: Draft): void {
  const store = storage();
  if (!store || !key) return;
  try {
    if (Object.keys(draft.fields).length === 0) store.removeItem(key);
    else store.setItem(key, JSON.stringify(draft));
  } catch {
    /* storage full or blocked: the edit still stays on this page */
  }
}

const valueOf = (row: AssemblyBomRow, field: string): DraftValue => (row as unknown as Record<string, DraftValue>)[field];

/**
 * A card was edited (or reverted): its draft becomes the row's unpublished
 * edits. A field edited again gets a new time; one no longer edited is dropped.
 */
export function saveCardDraft(row: AssemblyBomRow, now: number = Date.now()): void {
  const key = draftKeyOf(row);
  if (!key) return;
  const before = readDraft(key, now)?.fields ?? {};
  const fields: Draft["fields"] = {};
  for (const field of row.modified ?? []) {
    if (!DRAFT_FIELDS.includes(field)) continue;
    const v = valueOf(row, field);
    fields[field] = before[field] && before[field].v === v ? before[field] : { v, at: now };
  }
  writeDraft(key, { fields });
}

/** The part was published (from either page): nothing of it is a draft any more. */
export function clearCardDraft(row: AssemblyBomRow): void {
  const key = draftKeyOf(row);
  if (key) storage()?.removeItem(key);
}

/**
 * Puts the drafts back on the rows, through the table's own edit rules (a
 * bought part only takes a Part type...). `editsAt`: when the page's own
 * edits were made (its saved copy's time; 0 when it has none): a field the
 * page edited differently keeps the page's value unless the draft is newer.
 * Returns the rows unchanged (same array) when no draft applies.
 */
export function applyCardDrafts(rows: AssemblyBomRow[], editsAt: number = 0, now: number = Date.now()): AssemblyBomRow[] {
  if (!swept) {
    swept = true;
    sweepCardDrafts(now);
  }
  const drafts = new Map<string, Draft | null>();
  const draftOf = (row: AssemblyBomRow): Draft | null => {
    const key = draftKeyOf(row);
    if (!key) return null;
    if (!drafts.has(key)) drafts.set(key, readDraft(key, now));
    return drafts.get(key) ?? null;
  };
  const wanted = (row: AssemblyBomRow, fields: readonly string[]): Record<string, DraftValue> => {
    const draft = draftOf(row);
    if (!draft) return {};
    const out: Record<string, DraftValue> = {};
    for (const field of fields) {
      const entry = draft.fields[field];
      if (!entry || valueOf(row, field) === entry.v) continue;
      // The page's own edit of this field is newer than the draft's: it stays.
      if ((row.modified ?? []).includes(field) && entry.at <= editsAt) continue;
      out[field] = entry.v;
    }
    return out;
  };
  // Part type first: a part made Regular again can then take the other fields.
  let next = rows;
  for (const fields of [["partType"], DRAFT_FIELDS.filter((f) => f !== "partType")]) {
    let changed = false;
    const edited = next.map((row) => {
      const values = wanted(row, fields);
      if (Object.keys(values).length === 0) return row;
      changed = true;
      return { ...row, ...values } as AssemblyBomRow;
    });
    if (changed) next = applyTableEdit(next, edited, false).nextRows;
  }
  return next;
}

/**
 * Rows just edited or reverted on the assembly page: a draft field the row
 * now holds a different value for is the assembly's newer choice, so the
 * draft gives it up.
 */
export function syncCardDrafts(rows: readonly AssemblyBomRow[], now: number = Date.now()): void {
  const seen = new Set<string>();
  for (const row of rows) {
    const key = draftKeyOf(row);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    const draft = readDraft(key, now);
    if (!draft) continue;
    const fields = Object.fromEntries(Object.entries(draft.fields).filter(([f, e]) => valueOf(row, f) === e.v));
    if (Object.keys(fields).length !== Object.keys(draft.fields).length) writeDraft(key, { fields });
  }
}
