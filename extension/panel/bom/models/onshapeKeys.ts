/**
 * How an Onshape tab (document, workspace/version/microversion, element) is
 * turned into keys and IDs. One place, so a cache key, a cycle check and a
 * database record ID for the same tab always agree.
 */
import type { OnshapeKey } from "../api/bomApi";
import type { OnshapeBomTable, ParsedOnshapeBomRow } from "../load/onshapeBom";

type KeyFields = Pick<OnshapeKey, "documentID" | "wvmType" | "wvmID" | "elementID">;

/** The tab of a row or anything else carrying the four key fields. */
export const keyOf = (k: KeyFields): OnshapeKey => ({
  documentID: k.documentID,
  wvmType: k.wvmType,
  wvmID: k.wvmID,
  elementID: k.elementID,
});

/** The tab a BOM line (part or sub-assembly) comes from. */
export const itemKey = (item: ParsedOnshapeBomRow): OnshapeKey => ({
  documentID: item.itemSource.documentId,
  wvmType: item.itemSource.wvmType,
  wvmID: item.itemSource.wvmId,
  elementID: item.itemSource.elementId,
});

/**
 * The configuration a BOM line's instance uses ("" for none or the default):
 * a configured sub-assembly's items are read in it (getBom).
 */
export const instanceConfiguration = (item: Pick<ParsedOnshapeBomRow, "itemSource">): string => {
  const configuration = String(item.itemSource.configuration ?? "").trim();
  return configuration === "default" ? "" : configuration;
};

/**
 * What a configuration adds to a sub-assembly's IDs ("" for none): two
 * configurations of one assembly are two items, with their own rows, record
 * IDs and contents. "_c" + 8 hex characters (FNV-1a of the configuration),
 * so the record ID stays in the server's format (letters, digits, "_").
 */
export function configTag(configuration: string | undefined): string {
  if (!configuration) return "";
  let hash = 0x811c9dc5;
  for (let i = 0; i < configuration.length; i++) {
    hash ^= configuration.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `_c${hash.toString(16).padStart(8, "0")}`;
}

/**
 * A configuration as it goes into IDs and is compared ("" for none or the
 * default): trimmed, percent-decoded, and a "name=value;name=value" list put
 * in name order, so the same configuration always gives the same text.
 */
export function normalizeConfiguration(configuration: string | null | undefined): string {
  let c = String(configuration ?? "").trim();
  if (!c || c.toLowerCase() === "default") return "";
  // Onshape's BOM gives it base64-encoded ("JTQwc2NwPW..." is "%40scp=..."): decoded first.
  c = fromBase64Configuration(c) ?? c;
  // Split before decoding, so a value's own encoded ";" stays in its value.
  if (c.includes("=")) return c.split(";").map((p) => percentDecoded(p.trim())).filter(Boolean).sort().join(";");
  return percentDecoded(c);
}

/**
 * Characters a configuration may not hold (the server's isConfiguration):
 * C0 controls and DEL, C1 controls, and the bidi controls (LRM / RLM, the
 * embeddings and overrides, the isolates), which could make text look like
 * another size's.
 */
// eslint-disable-next-line no-control-regex
const CONTROL_CHARACTERS = /[\u0000-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/;

/** Percent-decoded ("%40scp" -> "@scp"), or as it is when it isn't valid percent-encoding. */
function percentDecoded(text: string): string {
  if (!/%[0-9a-f]{2}/i.test(text)) return text;
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}

/**
 * Onshape's encoded configuration: base64 of "name=value;..." text. Null
 * when `text` isn't that (plain "name=value" text, or base64 of something
 * else), so it's used as it is.
 */
function fromBase64Configuration(text: string): string | null {
  // Standard or URL-safe ("-", "_") base64, with or without its "=" padding.
  if (text.length < 4 || text.length % 4 === 1 || !/^[A-Za-z0-9+/_-]+={0,2}$/.test(text)) return null;
  try {
    const plain = text.replace(/=+$/, "").replace(/-/g, "+").replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(plain + "=".repeat((4 - (plain.length % 4)) % 4)), (ch) => ch.charCodeAt(0));
    // UTF-8 text ("M4 × 15" as well as plain ASCII); bytes that aren't UTF-8 mean it wasn't text.
    const decoded = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return decoded.includes("=") && !CONTROL_CHARACTERS.test(decoded) ? decoded : null;
  } catch {
    return null;
  }
}

/** The server's limit for a configuration it stores or compares (isConfiguration). */
const SERVER_CONFIGURATION_MAX = 500;

/**
 * The configuration as sent to the server, in lookups and in a saved part's
 * onshapeID (both through here, so they always match): the normalised text,
 * or "#" + its tag when the server would refuse that text (longer than 500
 * characters, or a control character after decoding). A refused one would
 * fail the whole lookup batch (then up to 500 single lookups) and the save.
 */
export function configurationForServer(configuration: string | null | undefined): string {
  const c = normalizeConfiguration(configuration);
  return c.length > SERVER_CONFIGURATION_MAX || CONTROL_CHARACTERS.test(c) ? `#${configTag(c)}` : c;
}

/**
 * A part's record ID: its Onshape key and part ID, plus the configuration's
 * tag when it has one (2026-12-24: every size of a configured part, e.g. an
 * M5 and an M10 nut from one library part, is its own record; they used to
 * share one). Unconfigured parts keep the IDs they always had.
 */
export const partRecordId = (k: KeyFields, partID: string, configuration?: string | null): string =>
  recordId(k, partID) + configTag(normalizeConfiguration(configuration));

/** "doc/w/wvm/elem": request caches and the saved-copy key. */
export const keyString = (k: KeyFields): string => `${k.documentID}/${k.wvmType}/${k.wvmID}/${k.elementID}`;

/** "doc_w_wvm_elem": identifies an assembly in the tree walk (visited / cycle checks). */
export const assemblyKeyId = (k: KeyFields): string => `${k.documentID}_${k.wvmType}_${k.wvmID}_${k.elementID}`;

/**
 * A row's ID, which is also its database record ID: the tab plus the part ID
 * (parts) or the BOM ID (assemblies, see bomIdOf).
 */
export const recordId = (k: KeyFields, entityID: string): string => `${assemblyKeyId(k)}_${entityID}`;

/** The database record a row saves to: its own id, or the part record found by catalog number (row.recordId). */
export const recordIdOf = (row: { id: string; recordId?: string }): string => row.recordId ?? row.id;

/**
 * The BOM ID used in record and row IDs: Onshape's BOM table ID, or the
 * element ID when Onshape gives none. Use it everywhere so they all agree.
 */
export function bomIdOf(bom: Pick<OnshapeBomTable, "id"> | null | undefined, key: Pick<OnshapeKey, "elementID">): string {
  return bom?.id || key.elementID;
}

/** The Onshape page of a tab, on `server` (enterprise users aren't on cad.onshape.com). */
export function buildOnshapeElementURL(server: string | null, key: OnshapeKey): string {
  const base = server || "https://cad.onshape.com";
  return `${base}/documents/${key.documentID}/${key.wvmType}/${key.wvmID}/e/${key.elementID}`;
}
