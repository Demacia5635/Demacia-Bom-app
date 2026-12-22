/**
 * The STL units marker (stlUnits, the user's request): STLs were exported in
 * metres (units=meter) before the panel asked Onshape for millimetres, and each one made
 * before the fix is redone on its assembly's next publish. The panel sends
 * stlUnits "mm" with an STL in millimetres (exported now, or carried over with
 * a stored "mm") and "" when there's no STL or a failed export left the old
 * one. Stored as "mm" or absent; absent = made before the fix.
 *
 * - "" removes the marker; anything else but "mm" is 400 BAD_STL_UNITS.
 * - "mm" with a new, non-empty stlLink stores it.
 * - "mm" with stlLink unchanged or not sent keeps a stored "mm" and adds
 *   nothing, so a metre STL can't be relabelled.
 * - A new or cleared stlLink without stlUnits (an older panel) removes it, so
 *   its STL stays unmarked.
 */

type Rec = Record<string, unknown>;
type Problem = { status: 400; code: string; message: string; fields: string[] };

export const STL_UNITS_MM = "mm";

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

/** What a save does to stlUnits: set it, remove it, or leave it; or why it's refused. */
export function stlUnitsChange(body: Rec, existing: Rec | null | undefined): { problem: Problem } | { set: true } | { unset: true } | { keep: true } {
    const sent = "stlUnits" in body;
    const units = body.stlUnits;
    if (sent && units !== STL_UNITS_MM && units !== "") {
        return { problem: { status: 400, code: "BAD_STL_UNITS", message: 'stlUnits must be "mm" or ""', fields: ["stlUnits"] } };
    }
    const linkSent = "stlLink" in body;
    const link = text(body.stlLink);
    const newLink = linkSent && link !== "" && link !== text(existing?.stlLink);
    if (units === "" || (linkSent && link === "")) return { unset: true };
    if (newLink) return units === STL_UNITS_MM ? { set: true } : { unset: true };
    return { keep: true };
}
