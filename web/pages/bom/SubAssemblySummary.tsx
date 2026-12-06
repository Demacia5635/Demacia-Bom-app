import { AuthenticatedImage } from "../../../shared/components/AuthenticatedImage";
import type { BomModel } from "../../../shared/util/misc/models";
import { useThemeSync } from "../../hooks/useThemeSync";
import { openOnshape, safeOnshapeUrl } from "../../../shared/util/misc/openExternal";
import { partDisplayName } from "../../util/partDisplayName";
import { recordImageSrc } from "../../../shared/util/parts/recordImage";
import { useThemeClasses } from "../../hooks/useThemeClasses";
import CopyButton from "../../components/CopyButton";
import { strings } from "./bom.strings";

/**
 * "Show Part Data" for a sub-assembly the team makes: it has only a BOM
 * record, so PartPortal (which saves to the part records) isn't used.
 * Read-only by choice; it's edited in the extension.
 */
export default function SubAssemblySummary({ bom }: { bom: BomModel }) {
    const t = strings.useT();
    const { isLight } = useThemeSync();
    const theme = useThemeClasses();
    const imageSrc = recordImageSrc(bom as any);

    const labelColor = isLight ? "text-zinc-600" : "text-zinc-500";

    // [strings key, value]; the key also picks the layout below.
    const fields: ["catalogHash" | "description" | "engineer" | "comments", string | undefined][] = [
        ["catalogHash", bom.catalogNumber],
        ["description", bom.description],
        ["engineer", bom.engineer],
        ["comments", bom.comments],
    ];

    return (
        <div className={`w-full max-w-4xl border rounded-2xl p-6 sm:p-8 space-y-6 my-auto transition-colors duration-200 ${theme.raisedCard}`}>
            <div className="flex items-center gap-5 pe-20">
                <div className={`w-24 h-24 shrink-0 border rounded-xl overflow-hidden flex items-center justify-center ${theme.imageBox}`}>
                    {imageSrc ? (
                        <AuthenticatedImage src={imageSrc} alt={bom.name || t("subAssembly")} className="w-full h-full object-cover" />
                    ) : (
                        <span className={`${labelColor} text-[10px] font-mono`}>{t("noImage")}</span>
                    )}
                </div>
                <div className="min-w-0 space-y-1">
                    <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-semibold uppercase tracking-wide bg-blue-500/15 text-blue-500">
                        {t("subAssembly")}
                    </span>
                    <h2 className="text-xl font-bold break-words"><bdi>{partDisplayName(bom, bom.id)}</bdi></h2>
                </div>
            </div>

            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {fields.map(([label, value]) => (
                    <div key={label} className={label === "description" || label === "comments" ? "sm:col-span-2" : ""}>
                        <dt className={`text-xs font-semibold uppercase tracking-wide ${labelColor}`}>{t(label)}</dt>
                        <dd className={`mt-1 text-sm whitespace-pre-wrap break-words ${theme.textValue}`}>
                            {label === "catalogHash" && value?.trim() ? <bdi dir="ltr">{value.trim()}</bdi> : value?.trim() || "—"}
                            {label === "catalogHash" && value?.trim() && <CopyButton text={value.trim()} what={t("catalogNumberWhat")} onHover={false} />}
                        </dd>
                    </div>
                ))}
            </dl>

            <div className="flex flex-wrap items-center gap-3">
                {safeOnshapeUrl(bom.onshapeURL) && (
                    <button
                        type="button"
                        onClick={() => openOnshape(bom.onshapeURL)}
                        className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium"
                    >
                        {t("openOnshape")}
                    </button>
                )}
                <span className={`text-xs ${labelColor}`}>{t("subAssemblyReadOnly")}</span>
            </div>
        </div>
    );
}
