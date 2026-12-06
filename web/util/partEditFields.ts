/**
 * Which part fields the website may change. Mass and size come only from
 * Onshape (saved by Publish BOM in the extension) and are read-only
 * everywhere else: shown, never edited or sent (the server refuses a changed
 * mass or size from the website).
 */

/** Saved by Publish BOM from Onshape; never edited or saved on the website. */
export const ONSHAPE_ONLY_FIELDS = ["mass", "size"] as const;

/** What the BOM table edits and saves for a part (only the changed ones are sent). */
export const BOM_SAVED_PART_FIELDS = [
  "name", "catalogNumber", "description", "engineer",
  "material", "price", "comments", "vendor",
] as const;

/** What Part Portal edits and saves (only the changed ones are sent). */
export const PART_PORTAL_FIELDS = ["name", "catalogNumber", "engineer", "material", "price", "description", "comments"] as const;
