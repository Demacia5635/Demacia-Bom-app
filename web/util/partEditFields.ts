/**
 * Which part fields the website may change (#42): only comments and price.
 * Everything else comes from Onshape or the extension and is read-only here;
 * the server refuses any other field from a website session
 * (NOT_EDITABLE_ON_WEBSITE), even an unchanged one, so only the changed ones
 * are sent.
 */

/** Saved by Publish BOM from Onshape; never edited or saved on the website. */
export const ONSHAPE_ONLY_FIELDS = ["mass", "size"] as const;

/** What the BOM table edits and saves for a part (only the changed ones are sent). */
export const BOM_SAVED_PART_FIELDS = ["comments", "price"] as const;

/** What Part Portal edits and saves (only the changed ones are sent). */
export const PART_PORTAL_FIELDS = ["comments", "price"] as const;
