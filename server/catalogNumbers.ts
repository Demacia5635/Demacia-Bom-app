/**
 * A part's identity (the user's rule, 2026-12-05): "the only unique thing
 * about a part should be its catalog number. If it has the same catalog
 * number, it's the same part. The Onshape ID should only be there as a
 * bonus." Onshape sometimes gives a Part Studio's parts new part IDs; the
 * record (and its id, which BOMs and work orders link to) stays, found by
 * its catalog number.
 *
 * Only MADE parts are identified this way. Bought ones (Standard Content,
 * marked standard, or with a vendor) often share a vendor number or a
 * placeholder ("N/A"), so they keep their Onshape key as identity.
 *
 * The comparison rule is the panel's (src/assembly-extension/sameParts.ts,
 * normalizeCatalogNumber): trimmed, upper case, placeholders count as none.
 * It's copied, not imported (Render runs server/ alone); catalogNumbers.test.ts
 * checks that the two agree.
 */
import { escapeRegex } from "./onshapeIds";

type Rec = Record<string, any>;

/** Bought, not made (Standard Content, marked standard, or with a vendor): no revision, no catalogKey. */
export const isStandardPart = (part: Rec | null | undefined) =>
    !!part?.isStandardContent || !!part?.markedStandard || (typeof part?.vendor === "string" && part.vendor.trim() !== "");

/** Values that mean "no number yet". Same as the panel's PLACEHOLDER. */
const PLACEHOLDER = /^(-+|_+|\?+|tbd|tba|n\/?a|none|x+)$/i;

/** A catalog number as compared ("" for none or a placeholder). */
export function normalizeCatalogNumber(value: unknown): string {
    const n = String(value ?? "").trim().toUpperCase();
    return n && !PLACEHOLDER.test(n) ? n : "";
}

/**
 * The part's identity key (stored as `catalogKey`): its normalized catalog
 * number when it's a made part, else "" (the field is then left unset).
 */
export function catalogKeyOf(part: Rec | null | undefined): string {
    if (!part || isStandardPart(part)) return "";
    return normalizeCatalogNumber(part.catalogNumber);
}

/**
 * A query for the parts that may hold these keys: by the stored catalogKey,
 * or by the raw catalog number for records saved before catalogKey existed
 * (case and spaces aside). Callers keep only those whose catalogKeyOf matches.
 */
export function catalogKeyQuery(keys: string[]): Rec {
    return {
        $or: [
            { catalogKey: { $in: keys } },
            { catalogNumber: { $in: keys.map((key) => new RegExp(`^\\s*${escapeRegex(key)}\\s*$`, "i")) } },
        ],
    };
}

const time = (part: Rec) => new Date(part.updatedAt ?? 0).getTime() || 0;

/**
 * Of several made parts with the same key (only before the duplicates are
 * merged, scripts/mergeCatalogDuplicates.ts), the one a lookup returns: the
 * most recently saved.
 */
export function preferredOf(parts: Rec[]): Rec | null {
    return parts.reduce<Rec | null>((best, part) => (!best || time(part) > time(best) ? part : best), null);
}
