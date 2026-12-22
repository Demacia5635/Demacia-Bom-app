import { useEffect, useMemo, useState } from "react";
import { fetchFromApi, type ApiError } from "../../../shared/util/api/ApiService";
import { useThemeSync } from "../../hooks/useThemeSync";
import BomTable from "./BomTable";
import type { BomModel, PartModel } from "../../../shared/util/misc/models";
import { isMadeRecord, splitStandard } from "../../util/standardItems";
import ErrorBanner, { ErrorText } from "../../components/ErrorBanner";
import { useThemeClasses } from "../../hooks/useThemeClasses";
import { matchesSearch, searchPattern } from "../../util/search";
import { useSearchShortcut } from "../../hooks/useSearchShortcut";
import { SkeletonList } from "../../components/Skeleton";
import { strings } from "./boms.strings";
import { useDocumentTitle } from "../../hooks/useDocumentTitle";

export type BomSummary = Omit<BomModel, 'description' | 'comments' | 'onshapeURL' | 'onshapeID' | 'parts' | 'subAssemblies' | 'createdAt'>;

export default function BomsPage() {
  const t = strings.useT();
  useDocumentTitle(t("title"));
  const { isLight } = useThemeSync();

  const [boms, setBoms] = useState<BomSummary[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<ApiError | null>(null);
  const theme = useThemeClasses();

  // Search by name or catalog # ("/" jumps to it, Esc clears it). Matching
  // sub-assemblies show too, under their parent when it matches as well.
  const [searchQuery, setSearchQuery] = useState("");
  const { inputRef: searchInputRef, onKeyDown: onSearchKeyDown } = useSearchShortcut(() => setSearchQuery(""));

  useEffect(() => {
    Promise.all([
      fetchFromApi<BomModel[]>("/db/bom/all"),
      // Only to recognise standard sub-assemblies by their part record; the
      // BOMs' own marks still work if this fails.
      fetchFromApi<PartModel[]>("/db/part/all").catch(() => [] as PartModel[]),
    ])
      .then(([data, parts]) => {
        // Standard (bought) sub-assemblies and their insides are on the Standard Parts page.
        const split = splitStandard(data, parts);
        const sorted = data
          .filter((bom) => isMadeRecord(split, bom.id))
          .sort((a, b) => {
            const timeA = a.updatedAt ? new Date(a.updatedAt).getTime() : 0;
            const timeB = b.updatedAt ? new Date(b.updatedAt).getTime() : 0;
            return timeB - timeA;
          });
        setBoms(sorted);
      })
      .catch((err: ApiError) => setError(err))
      .finally(() => setLoading(false));
  }, []);

  const textHeading = isLight ? "text-zinc-900" : "text-zinc-100";
  const pattern = useMemo(() => searchPattern(searchQuery), [searchQuery]);
  const shownBoms = useMemo(
    () => (pattern ? boms.filter((bom) => matchesSearch(pattern, [bom.name, bom.catalogNumber])) : boms),
    [boms, pattern]
  );

  if (loading) {
    return (
      <div className={`flex-1 w-full p-4 sm:p-8 max-w-7xl mx-auto transition-colors duration-200 ${isLight ? "bg-zinc-50" : "bg-zinc-950 text-zinc-100"}`}>
        <h1 className={`text-2xl font-bold mb-6 ${textHeading}`}>{t("title")}</h1>
        <SkeletonList label={t("loading")} />
      </div>
    );
  }

  return (
    <div className={`flex-1 w-full p-4 sm:p-8 max-w-7xl mx-auto transition-colors duration-200 ${isLight ? "bg-zinc-50" : "bg-zinc-950 text-zinc-100"}`}>
      <div className="flex justify-between items-center mb-6">
        <h1 className={`text-2xl font-bold ${textHeading}`}>{t("title")}</h1>
      </div>

      <div className="relative mb-6">
        <div className={`absolute inset-y-0 start-0 ps-3.5 flex items-center pointer-events-none ${theme.textMuted}`}>
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
          </svg>
        </div>
        <input
          ref={searchInputRef}
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onKeyDown={onSearchKeyDown}
          aria-label={t("search")}
          aria-keyshortcuts="/"
          placeholder={t("searchPlaceholder")}
          className={`w-full border rounded-xl ps-10 pe-16 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500 transition-all shadow-md ${theme.input}`}
        />
        {searchQuery && (
          <button
            onClick={() => setSearchQuery("")}
            className={`absolute inset-y-0 end-0 pe-3.5 flex items-center ${theme.textMuted} ${theme.hoverHeading} text-xs font-semibold`}
          >
            {t("clear")}
          </button>
        )}
      </div>

      {error && (
        <ErrorBanner title={t("loadError")} className="mb-6 p-4 rounded-lg">
          <ErrorText error={error} action="Error Loading Assemblies" />
        </ErrorBanner>
      )}

      {/* After a failed load the error says why; an empty table would only add "no BOMs". */}
      {!error && <BomTable boms={shownBoms} emptyText={pattern ? t("noMatch", { query: searchQuery.trim() }) : undefined} />}
    </div>
  );
}