/**
 * The part type on a part or BOM save (#44, shared/util/parts/partType.ts;
 * security review D2):
 * - `partType` sent: only "regular", "standard" or "purchased", else
 *   400 BAD_PART_TYPE.
 * - Not sent: the stored one stays; a record with none (saved before the
 *   field existed, or new) gets the one partTypeOf derives.
 * - The resolved type is always stored, so every exemption (catalog numbers,
 *   revision, Data Health, work orders) reads a stored, checked value.
 * - Changing it needs a signed-in session (403 PART_TYPE_NEEDS_SIGN_IN), and
 *   each change is recorded as an event ("part.type" / "bom.type", details
 *   { from, to }; who and actedVia like every event) besides the audit entry
 *   every save gets.
 */
import { isPartType, partTypeOf, type PartType } from "../../../shared/util/parts/partType";
import { recordEvent, whoOf } from "../../services/records/events";

type Rec = Record<string, any>;

/** How the event messages name each type. */
const TYPE_LABELS: Record<PartType, string> = { regular: "Regular part", standard: "Standard", purchased: "Purchased" };

type Problem = { status: number; code: string; message: string; fields: string[] };

/**
 * The type this save stores, and the one it replaces (`from`, only when it
 * changes an existing record), or why it's refused. `fields` is the cleaned
 * body; `stored` the record as saved (null when new).
 */
export function resolvePartType(
    fields: Rec,
    stored: Rec | null,
    signedIn: boolean,
): { problem: Problem } | { partType: PartType; from?: PartType } {
    const sent = Object.hasOwn(fields, "partType");
    if (sent && !isPartType(fields.partType)) {
        return { problem: { status: 400, code: "BAD_PART_TYPE", message: "partType must be \"regular\", \"standard\" or \"purchased\"", fields: ["partType"] } };
    }
    // The type it has now: the stored record's, or (new) what its own fields derive to.
    const current = partTypeOf(stored ?? { isStandardContent: fields.isStandardContent, markedStandard: fields.markedStandard });
    const partType: PartType = sent ? fields.partType : current;
    if (partType !== current && !signedIn) {
        return { problem: { status: 403, code: "PART_TYPE_NEEDS_SIGN_IN", message: "Sign in to change the part type", fields: ["partType"] } };
    }
    return stored && partType !== current ? { partType, from: current } : { partType };
}

/** The event for a changed type (recordEvent adds actedVia). */
export function recordTypeChange(kind: "part" | "bom", id: string, name: string, who: string | undefined, from: PartType, to: PartType): void {
    recordEvent({
        kind: `${kind}.type`, who, record: { kind, id, name },
        message: `${whoOf(who)} set ${name} to ${TYPE_LABELS[to]} (was ${TYPE_LABELS[from]})`,
        details: { from, to },
    });
}
