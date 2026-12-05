/**
 * What kind of Onshape tab the panel is on (assembly, Part Studio, drawing...):
 * the panel shows the BOM only for assemblies and says plainly what to do on
 * other tabs, instead of an Onshape error. One small request per tab
 * (documents/.../elements?elementId=, the same the in-page button uses),
 * remembered for the session.
 */
import { onshapeJson } from "../onshape/onshapeDirect";
import type { OnshapeLocation } from "../../extension/onshapeTab";

export type TabKind = "assembly" | "partstudio" | "other";

/** Onshape's elementType → what the panel does with it. */
export function tabKindOf(elementType: unknown): TabKind {
  if (elementType === "ASSEMBLY") return "assembly";
  if (elementType === "PARTSTUDIO") return "partstudio";
  return "other";
}

/** The approved wording (2026-12-01) for tabs that aren't assemblies. */
export const TAB_KIND_MESSAGES: Record<Exclude<TabKind, "assembly">, string> = {
  partstudio: "This is a Part Studio. Demacia BOM works with assemblies: open an assembly tab to see its bill of materials.",
  other: "This tab isn't an assembly. Open an assembly tab to see its bill of materials.",
};

const known = new Map<string, TabKind>();

/** The tab's kind (asked once per element). Rejects when Onshape can't say. */
export async function readTabKind(location: OnshapeLocation): Promise<TabKind> {
  const key = `${location.documentId}/${location.wvmType}/${location.wvmId}/${location.elementId}`;
  const cached = known.get(key);
  if (cached) return cached;
  const elements = await onshapeJson<{ elementType?: string }[]>(
    `/v9/documents/d/${location.documentId}/${location.wvmType}/${location.wvmId}/elements?elementId=${location.elementId}`
  );
  const kind = tabKindOf(Array.isArray(elements) ? elements[0]?.elementType : undefined);
  known.set(key, kind);
  return kind;
}
