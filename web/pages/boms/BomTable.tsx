import { useState, useEffect, useMemo, type MouseEvent } from "react";
import { useNavigate } from "react-router-dom";
import { fetchFromApi } from "../../../shared/util/api/ApiService";
import { AuthenticatedImage } from "../../../shared/components/AuthenticatedImage";
import { useThemeClasses } from "../../hooks/useThemeClasses";
import type { BomSummary } from "./BomsPage";
import type { BomModel } from "../../../shared/util/misc/models";
import { recordImageSrc } from "../../../shared/util/parts/recordImage";
import { fetchBomsByIds } from "../../../shared/util/api/records";
import ImageLightbox from "../../../shared/components/ImageLightbox";
import { bomPath } from "../../util/bomTrail";
import { strings } from "./boms.strings";
import { CatalogNumber } from "../../components/CopyButton";

interface BomRowProps {
  bom: BomSummary;
  level?: number;
  /** The assemblies above this row (for the BOM page's breadcrumbs). */
  trail?: string[];
  onImageClick: (e: MouseEvent, src: string) => void;
}

const BomRow: React.FC<BomRowProps> = ({
  bom,
  level = 0,
  trail = [],
  onImageClick,
}) => {
  const t = strings.useT();
  const navigate = useNavigate();
  const theme = useThemeClasses();
  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [subAssemblies, setSubAssemblies] = useState<BomSummary[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [hasSubAssemblies, setHasSubAssemblies] = useState<boolean | null>(null);

  const imageSrc = recordImageSrc(bom as any);

  // The list request already returns full records (with their sub-assemblies).
  const listedSubAssemblies = (bom as Partial<BomModel>).subAssemblies;

  // Pre-check if this sub-assembly has any sub-assemblies inside it
  useEffect(() => {
    let isMounted = true;

    async function checkSubAssemblies() {
      // Listed already: no extra request needed.
      if (Array.isArray(listedSubAssemblies)) {
        setHasSubAssemblies(listedSubAssemblies.length > 0);
        return;
      }
      try {
        const fullBom = await fetchFromApi<BomModel>(`/db/bom/id/${encodeURIComponent(bom.id)}`);
        if (isMounted) {
          setHasSubAssemblies(Boolean(fullBom?.subAssemblies && fullBom.subAssemblies.length > 0));
        }
      } catch {
        if (isMounted) setHasSubAssemblies(false);
      }
    }

    checkSubAssemblies();

    return () => {
      isMounted = false;
    };
  }, [bom.id, listedSubAssemblies]);

  const handleToggleExpand = async (e: MouseEvent) => {
    e.stopPropagation();
    if (!hasSubAssemblies) return;

    if (!isExpanded && subAssemblies.length === 0) {
      setLoading(true);
      try {
        const listed = (bom as Partial<BomModel>).subAssemblies;
        const fullBom = Array.isArray(listed) ? { subAssemblies: listed } : await fetchFromApi<BomModel>(`/db/bom/id/${encodeURIComponent(bom.id)}`);
        if (fullBom?.subAssemblies && fullBom.subAssemblies.length > 0) {
          // All sub-assemblies in one request.
          const records = await fetchBomsByIds(fullBom.subAssemblies.map((sub) => sub.bomID));
          const subBoms = fullBom.subAssemblies.map((sub) => {
              const subBomRecord = records.get(sub.bomID) ?? null;
              return {
                id: sub.bomID,
                name: subBomRecord?.name || sub.bomID,
                engineer: subBomRecord?.engineer || "",
                driveFileId: subBomRecord?.driveFileId,
                avatarID: subBomRecord?.avatarID,
                imageUrl: subBomRecord?.imageUrl,
                onshapeID: subBomRecord?.onshapeID,
              } as BomSummary;
            });
          setSubAssemblies(subBoms);
        }
      } catch (err) {
        console.error("Failed to load sub-assemblies:", err);
      } finally {
        setLoading(false);
      }
    }

    setIsExpanded((prev) => !prev);
  };

  return (
    <>
      <tr
        onClick={() => navigate(bomPath(bom.id, trail))}
        className={`${theme.rowHover} cursor-pointer transition-colors border-b ${theme.border}`}
      >
        <td
          className="py-3 px-2 sm:px-4"
          onClick={(e) => {
            e.stopPropagation();
            onImageClick(e, imageSrc || "FAILED");
          }}
        >
          <div
            className="w-12 h-12 rounded-lg overflow-hidden border border-zinc-300 dark:border-zinc-700 bg-zinc-100 dark:bg-zinc-950 flex items-center justify-center shrink-0 hover:opacity-80 transition-opacity"
            style={{ marginInlineStart: `${level * 16}px` }}
            title={t("clickToEnlarge")}
          >
            {imageSrc ? (
              <AuthenticatedImage
                src={imageSrc}
                alt={bom.name || t("bomAlt")}
                className="w-full h-full object-cover"
              />
            ) : (
              <span className={`${theme.textMuted} text-[10px] font-mono`}>{t("noImg")}</span>
            )}
          </div>
        </td>
        <td className={`py-3 px-2 sm:px-4 text-xs font-mono whitespace-nowrap ${theme.textValue}`}>
          <CatalogNumber value={bom.catalogNumber} />
        </td>
        <td className="py-3 px-2 sm:px-4 font-medium text-sm">
          <div className="flex items-center gap-2">
            {/* Show expand arrow ONLY if sub-assemblies exist */}
            {hasSubAssemblies ? (
              <button
                type="button"
                onClick={handleToggleExpand}
                className="p-2 -m-1 sm:p-1 sm:m-0 rounded hover:bg-zinc-200 dark:hover:bg-zinc-800 transition-colors text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100"
                title={t("toggleSubassemblies")}
              >
                {loading ? "⏳" : isExpanded ? "▼" : <span className="inline-block rtl:-scale-x-100">▶</span>}
              </button>
            ) : (
              <span className="w-5" /> // Alignment spacer when no arrow
            )}
            <span className="min-w-0">
              <span className="break-words">{bom.name || t("unnamed")}</span>
              {bom.engineer && <span className={`sm:hidden block text-xs font-normal ${theme.textMuted}`}>{bom.engineer}</span>}
            </span>
          </div>
        </td>
        <td className={`py-3 px-2 sm:px-4 text-sm hidden sm:table-cell ${theme.textMuted}`}>
          {bom.engineer || t("notAvailable")}
        </td>
      </tr>

      {isExpanded &&
        subAssemblies.map((subBom) => (
          <BomRow
            key={`${bom.id}-${subBom.id}`}
            bom={subBom}
            level={level + 1}
            trail={[...trail, bom.id]}
            onImageClick={onImageClick}
          />
        ))}
    </>
  );
};

/** `emptyText`: shown when there are no rows (e.g. a search found nothing). */
const BomTable: React.FC<{ boms: BomSummary[]; emptyText?: string }> = ({ boms, emptyText }) => {
  const t = strings.useT();
  const theme = useThemeClasses();
  const [enlargedImageSrc, setEnlargedImageSrc] = useState<string | null>(null);


  // Only top-level assemblies: leave out any that is a sub-assembly of another.
  // The list request already returns each assembly's sub-assemblies.
  const rootBoms = useMemo(() => {
    const childBomIds = new Set<string>();
    for (const bom of boms) {
      for (const sub of (bom as Partial<BomModel>).subAssemblies ?? []) {
        if (sub.bomID) childBomIds.add(sub.bomID);
      }
    }
    return boms.filter((bom) => !childBomIds.has(bom.id));
  }, [boms]);

  const handleImageClick = (e: MouseEvent, src: string) => {
    e.stopPropagation();
    setEnlargedImageSrc(src);
  };

  return (
    <div className={`${theme.cardWithText} border rounded-xl overflow-hidden shadow-md`}>
      <table className="w-full text-start border-collapse">
        <thead>
          <tr className={`${theme.tableHeader} border-b ${theme.border} text-xs font-semibold uppercase tracking-wider`}>
            <th className="py-3.5 px-2 sm:px-4 w-16 sm:w-24">{t("image")}</th>
            <th className="py-3.5 px-2 sm:px-4">{t("catalogNo")}</th>
            <th className="py-3.5 px-2 sm:px-4">{t("assemblyName")}</th>
            <th className="py-3.5 px-2 sm:px-4 hidden sm:table-cell">{t("engineer")}</th>
          </tr>
        </thead>
        <tbody>
          {rootBoms.length === 0 && (
            <tr>
              <td colSpan={4} className={`py-8 text-center text-sm ${theme.textMuted}`}>
                {emptyText ?? t("empty")}
              </td>
            </tr>
          )}
          {rootBoms.map((bom) => (
            <BomRow
              key={bom.id}
              bom={bom}
              onImageClick={handleImageClick}
            />
          ))}
        </tbody>
      </table>

      {/* Enlarged Image Preview Overlay Modal Portal */}
      <ImageLightbox
        src={enlargedImageSrc}
        images={[...new Set(rootBoms.map((bom) => recordImageSrc(bom as any)).filter(Boolean))]}
        onClose={() => setEnlargedImageSrc(null)}
      />
    </div>
  );
};

export default BomTable;