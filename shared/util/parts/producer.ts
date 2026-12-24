/**
 * Who a part's Designer column names (the user, 2026-12-24). Shown only:
 * nothing here is saved.
 * - Purchased: its producer. The vendor field when it names one, else the
 *   maker its catalog number starts with ("am-2235a" → AndyMark), else a
 *   generic purchased item. Known makers by their short names (WCP, REV, SDS…).
 * - Standard (screws, nuts): "Standard Item".
 * - Regular: the designer saved on the record.
 *
 * Shared with the server and the extension panel (no React or i18n here): the
 * words for "standard" and "generic" are in designer.strings.ts (designerText).
 */
import { partTypeOf, type PartTypeFields } from "./partType";

/** What the extension saves as the designer of Onshape Standard Content (shown as "Standard Item"). */
export const STANDARD_PART_ENGINEER = "Standard Part";

/** The fields shownDesigner reads (a part or BOM record, or a table row). */
export interface DesignerFields extends PartTypeFields {
  engineer?: unknown;
  vendor?: unknown;
  catalogNumber?: unknown;
}

/** Makers by catalog-number prefix (lowercase, the text before the first "-"), by their short names (the user's choice). */
export const PRODUCER_PREFIXES: Readonly<Record<string, string>> = {
  am: "AndyMark",
  wcp: "WCP",
  rev: "REV",
  ttb: "TTB",
  sds: "SDS",
  ctre: "CTRE",
  vex: "VEX",
};

/**
 * Vendor names as saved (lowercase) → the short name shown. A vendor not
 * listed shows as saved.
 */
const VENDOR_SHORT_NAMES: Readonly<Record<string, string>> = {
  "west coast products": "WCP",
  wcp: "WCP",
  andymark: "AndyMark",
  "andy mark": "AndyMark",
  "rev robotics": "REV",
  rev: "REV",
  "swerve drive specialties": "SDS",
  sds: "SDS",
  "the thrifty bot": "TTB",
  "thrifty bot": "TTB",
  ttb: "TTB",
  "cross the road electronics": "CTRE",
  "ctr electronics": "CTRE",
  ctre: "CTRE",
  "vex robotics": "VEX",
  vexpro: "VEX",
  vex: "VEX",
};

/** Vendor values that name nobody (saved as placeholders). */
const PLACEHOLDER_VENDORS = new Set(["", "n/a", "na", "-", "—", "none", "generic", "custom", "unknown"]);

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** The maker of a purchased item, by its short name: its vendor, else its catalog number's prefix; "" when neither says. */
export function producerOf(record: DesignerFields): string {
  const vendor = text(record.vendor);
  const key = vendor.toLowerCase().replace(/\s+/g, " ");
  if (!PLACEHOLDER_VENDORS.has(key)) return Object.hasOwn(VENDOR_SHORT_NAMES, key) ? VENDOR_SHORT_NAMES[key] : vendor;
  const catalog = text(record.catalogNumber).toLowerCase();
  const dash = catalog.indexOf("-");
  const prefix = dash > 0 ? catalog.slice(0, dash) : "";
  return Object.hasOwn(PRODUCER_PREFIXES, prefix) ? PRODUCER_PREFIXES[prefix] : "";
}

/** What the Designer column shows, before translation (designerText turns it into words). */
export type ShownDesigner =
  | { kind: "designer"; name: string }
  | { kind: "producer"; name: string }
  | { kind: "standard" }
  | { kind: "genericPurchased" };

export function shownDesigner(record: DesignerFields): ShownDesigner {
  const type = partTypeOf(record);
  if (type === "standard") return { kind: "standard" };
  if (type === "purchased") {
    const producer = producerOf(record);
    return producer ? { kind: "producer", name: producer } : { kind: "genericPurchased" };
  }
  return { kind: "designer", name: text(record.engineer) };
}
