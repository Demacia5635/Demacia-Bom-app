/**
 * STL units (2026-12-22): STLs are exported in millimetres
 * (onshapeDirect.exportPartStl, units=millimeter). Before that fix they were
 * made in metres (units=meter), 1000 times too small in a slicer, which reads mm. A part's record says "mm" (stlUnits) once its STL was
 * exported in millimetres; without it, Publish BOM exports the STL again,
 * even when the model hasn't changed.
 *
 * The server (Serv) stores "mm" only with a new STL link, keeps it with an
 * unchanged one only if it already had it (so an old metre STL can't be relabelled),
 * and removes it on "". Any other value is refused.
 */
export const STL_UNITS = "mm";

/** The record's marker, as the row keeps it (undefined: none, so an old metre STL). */
export function savedStlUnits(record: unknown): string | undefined {
  const units = (record as { stlUnits?: unknown } | null | undefined)?.stlUnits;
  return units === STL_UNITS ? STL_UNITS : undefined;
}

/** A saved STL made before the fix: export it again. */
export const isOldStl = (saved: { stlLink?: string; stlUnits?: string } | undefined): boolean =>
  !!saved?.stlLink && saved.stlUnits !== STL_UNITS;

/**
 * What the part's save sends: "mm" when the STL it keeps is in millimetres
 * (exported now, or carried over with the marker), "" otherwise (no STL, or a
 * failed export left the old metre one).
 */
export function stlUnitsToSend(saved: { stlLink?: string; stlUnits?: string }): "mm" | "" {
  return saved.stlLink && saved.stlUnits === STL_UNITS ? STL_UNITS : "";
}
