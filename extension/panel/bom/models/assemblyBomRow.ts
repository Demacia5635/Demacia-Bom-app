import type BomTableRow from "../../../../shared/util/misc/bomTableRow";
import type { PartType } from "../rows/partType";

/**
 * Whether the item has a database record:
 *  - "db"           : saved in our database (Publish BOM replaces the record).
 *  - "onshape-only" : only in Onshape so far; Publish BOM creates its record.
 * Both are edited the same way; edits stay local until Publish BOM.
 */
type BomRowSource = "db" | "onshape-only";

export default interface AssemblyBomRow extends BomTableRow {
  source: BomRowSource;
  /** True for rows that represent a sub-assembly (bom) rather than a part. */
  isAssembly: boolean;
  /**
   * Onshape configuration of the row's instance (empty for the default):
   * a part's exports use it, a sub-assembly's items are read in it.
   */
  configuration?: string;
  /** Onshape Standard Content (screws, nuts, washers...): bought, not made, and not editable. */
  isStandardContent?: boolean;
  /**
   * Part type (rows/partType.ts): "regular" (made), "standard" or "purchased"
   * (both bought: locked, no files or revision). A bought sub-assembly is one
   * item: its insides are shown under it (locked, greyed) but not checked or
   * published (withoutBoughtInsides). Saved on Publish BOM. Read it with
   * partTypeOf (Standard Content is always "standard").
   */
  partType?: PartType;
  /**
   * Set to Standard on load as a mirrored copy of a bought item
   * (markMirroredBought): said on hover while it's still an unpublished change.
   */
  partTypeFromMirror?: boolean;
  /**
   * Set to Purchased on load because it has a vendor (markVendorPurchased):
   * said on hover while it's still an unpublished change.
   */
  partTypeFromVendor?: boolean;
  /** The Part type saved in its record, when one was (undefined: never picked, so the automatic rules apply). */
  partTypeSaved?: PartType;
  /**
   * The mirrored-copy questions (mirrorQuestionKey) whose Yes merged a copy
   * into this row (applyMirrorAnswers): checked against the saved answers.
   */
  mirrorMerged?: string[];
  /**
   * Display only, never saved: every use of this item is inside a bought
   * sub-assembly (markBoughtInsides), so its cells are locked and greyed.
   */
  insideBought?: boolean;
  /**
   * Keys of editable cells whose value differs from `baseline`: what Publish
   * BOM would change. Edits stay local (and in the saved copy of the tree)
   * until Publish BOM, which writes them to Onshape and the database.
   */
  modified?: string[];
  /**
   * The catalog number the name filled in (fillCatalogNumberFromName). While
   * the cell still holds it as an unpublished change, it says so on hover
   * (isFilledFromName); a user edit of the cell drops it.
   */
  catalogNumberFromName?: string;
  /**
   * A part's database record id, when it isn't this row's id (the Onshape
   * key): the record was found by catalog number, saved under another key
   * (the part was rebuilt or moved in Onshape). Publish saves to it, and its
   * Onshape key moves to this one. Use recordIdOf(row).
   */
  recordId?: string;
  /** The Onshape key (as a record id) that record is saved under now. */
  recordKey?: string;
  /** Editable values as saved in the database, or as loaded when the item isn't saved yet. */
  baseline?: Record<string, string | number>;
  /** Editable values as loaded by the last Refresh BOM; cells changed from these are written to Onshape. */
  loaded?: Record<string, string | number>;
  /** Drive file IDs currently saved for this item, replaced (then deleted) by Publish BOM. */
  saved?: {
    avatarID?: string;
    stlLink?: string;
    /** "mm": the saved STL was exported in millimetres (stlUnits.ts); absent: before the fix (metres), re-exported on Publish. */
    stlUnits?: string;
    parasolidLink?: string;
    filesModelVersion?: string;
    /** The part's shape fingerprint as saved (geometryHash.ts); read again when its model changed. */
    geometryHash?: string;
  };
  /**
   * The database record's updatedAt (ISO) when this row was loaded or last
   * published here; "" when it wasn't saved. Publish BOM stops if the record
   * changed since (someone else published it), instead of overwriting it.
   */
  dbUpdatedAt?: string;
  /**
   * Made parts: bounding box from Onshape, e.g. "25 × 8 × 8 mm" (shared/util/parts/partSize).
   * undefined until read (only while "Show size" is on, or on Publish BOM);
   * "" when Onshape couldn't give one. Not an edit: saved on Publish when known.
   */
  size?: string;
  /**
   * What Onshape itself says (its BOM at the last load), for Publish's
   * name / material question (publishConflicts): absent when Onshape had no
   * value to compare (e.g. no Material column).
   */
  onshape?: { name?: string; material?: string };
  /**
   * The server refused to look this item up in the database (e.g. an Onshape
   * ID it doesn't accept): it's shown from Onshape only, marked as a problem.
   */
  lookupProblem?: string;
  /**
   * Set only when `size` came from the database: the model version it was
   * read at (the record's filesModelVersion, "" if unknown). A different
   * current version means the geometry changed, so the size is read again.
   * undefined for sizes just read from Onshape.
   */
  sizeVersion?: string;
  /**
   * A part combined from several items with the same catalog number (the user
   * chose "Combine", see copyRows.ts): the copies used under this row's
   * parent, each as it was loaded (own Onshape part, quantity). Not shown in
   * the table, published, counted or checked themselves: Publish BOM writes
   * edits to every copy.
   */
  copies?: AssemblyBomRow[];
  /**
   * Mass and size come only from Onshape (the user's rule, 2026-12-06). Set
   * when Onshape couldn't give this part's mass just now: Publish leaves the
   * saved mass as it is instead of sending a value Onshape didn't give.
   */
  massUnknown?: boolean;
  /** Parts: whether Publish BOM keeps an STL / Parasolid (unticking deletes it on publish). */
  wantStl?: boolean;
  wantParasolid?: boolean;
}
