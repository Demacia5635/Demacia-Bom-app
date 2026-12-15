/**
 * Data health in the language shown: section titles by problem code, and each
 * problem's line from its textKey + vars (server: GET /db/health). A code or
 * textKey the website doesn't know (an older or newer server) shows the
 * server's English title / message, as before.
 */
import { isolate } from "../../../../shared/i18n/language";
import { catalogProblemText } from "../../../../shared/util/parts/parts.strings";
import type { CatalogProblemCode } from "../../../../shared/util/parts/catalogNumbers";
import type { HealthProblem } from "./healthGroups";
import { strings } from "./health.strings";

type Key = keyof typeof strings.en;

const has = (key: string): key is Key => key in strings.en;

/** The section title for a code, or undefined when the website has none (use the server's). */
export function healthTitle(code: string): string | undefined {
  const key = `title_${code}`;
  return has(key) ? strings.t(key) : undefined;
}

/** "workspace 3f9c1a, version b72e04": each source once, the kinds translated. */
function sourcesText(kinds = "", ids = ""): string {
  const idList = ids.split("|");
  const seen = new Set<string>();
  const out: string[] = [];
  kinds.split("|").forEach((kind, i) => {
    const pair = `${kind}|${idList[i] ?? ""}`;
    if (!kind || seen.has(pair)) return;
    seen.add(pair);
    const label = has(`source_${kind}`) ? strings.t(`source_${kind}` as Key) : kind;
    out.push(`${label} ${isolate(idList[i] ?? "")}`);
  });
  return out.join(", ");
}

/** A problem's line in the language shown (its server message when the textKey is missing or unknown). */
export function healthProblemText(problem: Pick<HealthProblem, "textKey" | "vars" | "message">): string {
  const key = problem.textKey;
  const v = problem.vars ?? {};
  if (!key) return problem.message;
  if (key.startsWith("catalog.")) {
    return catalogProblemText({ code: key.slice("catalog.".length) as CatalogProblemCode, vars: v, message: problem.message });
  }
  const textKey = `text_${key}`;
  if (!has(textKey)) return problem.message;
  switch (key) {
    case "CATALOG_NUMBER_DUPLICATE":
      return strings.t(textKey, { catalogNumber: isolate(v.catalogNumber ?? ""), count: v.count ?? "" });
    case "ASSEMBLY_NAME_DUPLICATE":
      return strings.t(textKey, { count: v.count ?? "", parent: isolate(v.parent ?? ""), name: isolate(v.name ?? "") });
    case "ASSEMBLY_IN_TWO_WORKSPACES":
      return strings.t(textKey, { count: v.count ?? "", sources: sourcesText(v.sourceKinds, v.sourceIDs) });
    default:
      return strings.t(textKey, v);
  }
}
