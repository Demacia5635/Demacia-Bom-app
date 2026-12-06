import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fetchFromApi } from "../../../shared/util/api/ApiService";
import { bomPath } from "../../util/bomTrail";
import { useThemeClasses } from "../../hooks/useThemeClasses";
import { AssemblyThumb } from "./BomBreadcrumbs";
import { strings } from "./bom.strings";

interface UsedInEntry {
  id: string;
  name?: string;
  catalogNumber?: string;
  quantity?: number;
  driveFileId?: string;
  avatarID?: string;
  imageUrl?: string;
  thumbnailURL?: string;
}

/**
 * "Used in" on the BOM page (QW3): the assemblies that list this one as a
 * sub-assembly, each with its picture and a link. Hidden when the server
 * doesn't have the route yet (an older server answers 404).
 */
export default function BomUsedIn({ bomId }: { bomId: string }) {
  const t = strings.useT();
  const theme = useThemeClasses();
  const [parents, setParents] = useState<UsedInEntry[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchFromApi<UsedInEntry[]>(`/db/bom/usedIn/${encodeURIComponent(bomId)}`)
      .then((list) => { if (!cancelled) setParents(list || []); })
      .catch(() => { /* older server, or offline: leave it out */ });
    return () => {
      cancelled = true;
    };
  }, [bomId]);

  if (!parents) return null;
  return (
    <section aria-label={t("usedIn")} className="print:hidden">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h2 className={`text-xs font-semibold uppercase tracking-wide ${theme.textLabel}`}>{t("usedInCount", { count: parents.length })}</h2>
        {parents.length === 0 && <span className={theme.textMuted}>{t("usedInNone")}</span>}
        {parents.map((p) => (
          <Link
            key={p.id}
            to={bomPath(p.id)}
            className={`inline-flex items-center gap-1.5 rounded-full border ps-0.5 pe-2.5 py-0.5 hover:border-blue-500 hover:text-blue-500 ${theme.border} ${theme.textValue}`}
          >
            <AssemblyThumb record={p} />
            <bdi className="font-medium">{p.name || p.id}</bdi>
            {p.quantity != null && p.quantity !== 1 && <span className={`text-xs ${theme.textMuted}`}><bdi>×{p.quantity}</bdi></span>}
          </Link>
        ))}
      </div>
    </section>
  );
}
