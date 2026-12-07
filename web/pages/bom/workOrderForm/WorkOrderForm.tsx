import { errorNote } from "../../../util/errorToast";
import { useState, type FormEvent, type ChangeEvent } from "react";
import { useNavigate } from "react-router-dom";
import { useThemeSync } from "../../../hooks/useThemeSync";
import { fetchFromApi } from "../../../../shared/util/api/ApiService";
import { CheckFailed } from "../../../../shared/util/api/friendlyError";
import { catalogTree, loadBomTree, workOrderLines, type BomTree } from "../../../../shared/util/bom/bomTree";
import { isPurchasedPart, type PartModel, type WorkOrderModel, type WorkOrderPartModel } from "../../../../shared/util/misc/models";
import { workOrderCatalogProblems } from "../../../../shared/util/parts/workOrderCatalog";
import ErrorBanner from "../../../components/ErrorBanner";
import { useThemeClasses } from "../../../hooks/useThemeClasses";
import { isolate } from "../../../../shared/i18n/language";
import { strings } from "../bom.strings";
import { getSession } from "../../../auth/auth";
import { catalogProblemText } from "../../../../shared/util/parts/parts.strings";

/**
 * A made part's manufacturing method from the files it keeps (the STL /
 * Parasolid ticks in the BOM extension): STL -> "Printed", Parasolid -> "CNC".
 * Both or neither: left to the default ("Manual") for a person to choose.
 * Parts saved before the ticks existed go by the files they have.
 */
function methodFromFiles(part: PartModel | null): string | undefined {
    if (!part) return undefined;
    const hasChoice = typeof part.wantStl === "boolean" || typeof part.wantParasolid === "boolean";
    const stl = hasChoice ? !!part.wantStl : !!part.stlLink;
    const parasolid = hasChoice ? !!part.wantParasolid : !!part.parasolidLink;
    if (stl && !parasolid) return "Printed";
    if (parasolid && !stl) return "CNC";
    return undefined;
}

interface WorkOrderFormData {
    name: string;
    workOrderOwner: string;
    description: string;
    comments: string;
}

interface WorkOrderFormProps {
    bomId: string;
    avatarID?: string;
    onCancel?: () => void;
    /** Told when creating starts and ends, so the dialog around it can't be closed meanwhile. */
    onBusyChange?: (busy: boolean) => void;
}

export function WorkOrderForm({ bomId, avatarID, onCancel, onBusyChange }: WorkOrderFormProps) {
    const t = strings.useT();
    const { isLight } = useThemeSync();
    const theme = useThemeClasses();
    const navigate = useNavigate();

    const [formData, setFormData] = useState<WorkOrderFormData>({
        name: "",
        // The signed-in person (on the team's shared account: the one picked); they can change it.
        workOrderOwner: getSession()?.user.name ?? "",
        description: "",
        comments: "",
    });
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(false);

    const handleChange = (
        e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
    ) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

    /**
     * Checks every catalog number in the assembly against the numbering rules
     * (shared/util/parts/catalogNumbers.ts, the same the BOM extension shows; any
     * assembly level may be the top: shared/util/parts/workOrderCatalog.ts) and throws
     * listing the problems, if any.
     */
    function checkCatalogNumbers(tree: BomTree) {
        const { root, names } = catalogTree(tree);
        const problems = workOrderCatalogProblems(root);
        if (problems.length === 0) return;
        const shown = problems.slice(0, 5).map((p) => `• "${isolate(names.get(p.id) ?? p.id)}": ${catalogProblemText(p)}`);
        const more = problems.length > 5 ? `\n${t("andMore", { count: problems.length - 5 })}` : "";
        throw new CheckFailed(`${t("catalogNeedsFixing")}\n${shown.join("\n")}${more}`);
    }

    /**
     * One work-order line per part under the assembly (a part used in several
     * places once), the same parts the work-order page lists (both use
     * workOrderLines, shared/util/bom/bomTree.ts). A bought sub-assembly is one purchased line,
     * without the parts inside it. Quantities aren't stored: the page shows the
     * BOM's current totals.
     */
    function collectWorkOrderParts(tree: BomTree): WorkOrderPartModel[] {
        const { totals, bought: boughtAssemblies } = workOrderLines(tree);

        const collectedParts: WorkOrderPartModel[] = [];
        for (const partID of totals.keys()) {
            // Every part listed in a BOM is in the tree (a bought sub-assembly
            // needs no record: it's purchased).
            const partRecord: PartModel | null = tree.parts.get(partID) ?? null;

            const catalogNumber = partRecord?.catalogNumber || "";
            const material = partRecord?.material?.trim() || "";
            const engineer = partRecord?.engineer?.trim() || "";

            // Bought, not made (Onshape Standard Content such as screws, a part
            // with a vendor, one marked standard in the extension, or a bought
            // sub-assembly): no catalog number, material or engineer needed.
            const isPurchased = boughtAssemblies.has(partID) || isPurchasedPart(partRecord);

            if (!isPurchased) {
                // Catalog numbers were checked for the whole tree first (checkCatalogNumbers).
                // Non-purchased parts need a material and an engineer (a line
                // without a saved part has neither: it was never published).
                if (!partRecord) throw new CheckFailed(t("partNotPublished"));
                const vars = { name: isolate(partRecord.name || partID), catalog: isolate(catalogNumber) };
                if (!material) {
                    throw new CheckFailed(t(catalogNumber ? "missingMaterial" : "missingMaterialNoNumber", vars));
                }
                if (!engineer) {
                    throw new CheckFailed(t(catalogNumber ? "missingEngineer" : "missingEngineerNoNumber", vars));
                }
            }

            const method = isPurchased ? "Purchased" : methodFromFiles(partRecord);
            collectedParts.push({
                partID,
                // No quantities: a work order follows its live BOM, and the
                // work-order page always shows the BOM's current totals.
                // Purchased parts aren't manufactured, so their progress isn't tracked.
                statusCode: isPurchased ? "Untracked" : 0,
                // Made parts: Printed / CNC from their STL / Parasolid tick.
                ...(method ? { manufacturingMethod: method } : {}),
                productionGCOwner: "",
                productionMakingOwner: "",
                updatedAt: new Date().toISOString(),
                createdAt: new Date().toISOString(),
            });
        }
        return collectedParts;
    }

    const handleSubmit = async (e: FormEvent) => {
        e.preventDefault();
        setError(null);
        setLoading(true);
        onBusyChange?.(true);

        try {
            // Random, so two work orders made at the same moment can't collide. Older
            // work orders keep their Date.now() ids (and addresses).
            const id = crypto.randomUUID();
            if (!bomId || bomId === "undefined") {
                throw new CheckFailed(t("assemblyIdMissing"));
            }
            // The whole assembly once (shared/util/bom/bomTree.ts), for both steps below.
            const tree = await loadBomTree(bomId);
            checkCatalogNumbers(tree);
            const parts = collectWorkOrderParts(tree);

            const payload: WorkOrderModel = {
                id: id,
                name: formData.name.trim(),
                bomID: bomId,
                workOrderOwner: formData.workOrderOwner.trim(),
                description: formData.description.trim(),
                parts: parts,
                avatarID: avatarID,
                comments: formData.comments,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
            };

            // Same server as every other request (localhost:5050 when run locally).
            await fetchFromApi(`/db/workOrder/id/${encodeURIComponent(id)}`, {
                method: "POST",
                body: JSON.stringify(payload),
            });

            navigate(`/workOrder/${id}`);
        } catch (err: any) {
            setError(errorNote(t("workOrderNotCreated"), err, "Creating a work order"));
        } finally {
            setLoading(false);
            onBusyChange?.(false);
        }
    };

    // Dynamic theme classes
    const formBg = isLight ? "bg-white border-zinc-300 text-zinc-900 shadow-xl" : "bg-zinc-900 border-zinc-800 text-zinc-100 shadow-xl";
    const inputBg = isLight ? "bg-zinc-50 border-zinc-300 text-zinc-900 placeholder-zinc-500 focus:ring-blue-600/50 focus:border-blue-600" : "bg-zinc-950 border-zinc-800 text-zinc-100 placeholder-zinc-600 focus:ring-blue-500/50 focus:border-blue-500";
    const cancelBtnClass = isLight ? "bg-zinc-300 hover:bg-zinc-400 text-zinc-800 focus:ring-zinc-400" : "bg-zinc-600 hover:bg-zinc-500 text-white focus:ring-zinc-400";

    return (
        <form
            onSubmit={handleSubmit}
            className={`max-w-xl mx-auto border rounded-2xl p-4 sm:p-6 space-y-5 transition-colors duration-200 ${formBg}`}
        >
            <h2 className={`text-xl font-bold tracking-tight mb-4 ${theme.textHeading}`}>
                {t("workOrderDetails")}
            </h2>

            {error && (
                <ErrorBanner className="p-3 rounded-lg text-xs font-medium whitespace-pre-line max-h-60 overflow-y-auto">
                    {error}
                </ErrorBanner>
            )}

            {/* Name and Work Order Owner in a single row */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                    <label
                        htmlFor="name"
                        className={`block text-xs font-semibold uppercase tracking-wider ${theme.textLabel}`}
                    >
                        {t("name")}
                    </label>
                    <input
                        type="text"
                        id="name"
                        name="name"
                        value={formData.name}
                        onChange={handleChange}
                        placeholder={t("namePlaceholder")}
                        required
                        className={`w-full border rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:ring-2 transition-all ${inputBg}`}
                    />
                </div>

                <div className="space-y-1.5">
                    <label
                        htmlFor="workOrderOwner"
                        className={`block text-xs font-semibold uppercase tracking-wider ${theme.textLabel}`}
                    >
                        {t("owner")}
                    </label>
                    <input
                        type="text"
                        id="workOrderOwner"
                        name="workOrderOwner"
                        value={formData.workOrderOwner}
                        onChange={handleChange}
                        placeholder={t("ownerPlaceholder")}
                        required
                        className={`w-full border rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:ring-2 transition-all ${inputBg}`}
                    />
                </div>
            </div>

            {/* Description */}
            <div className="space-y-1.5">
                <label
                    htmlFor="description"
                    className={`block text-xs font-semibold uppercase tracking-wider ${theme.textLabel}`}
                >
                    {t("description")}
                </label>
                <textarea
                    id="description"
                    name="description"
                    rows={2}
                    value={formData.description}
                    onChange={handleChange}
                    placeholder={t("descriptionPlaceholder")}
                    className={`w-full border rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:ring-2 transition-all resize-none ${inputBg}`}
                />
            </div>

            {/* Comments */}
            <div className="space-y-1.5">
                <label
                    htmlFor="comments"
                    className={`block text-xs font-semibold uppercase tracking-wider ${theme.textLabel}`}
                >
                    {t("comments")}
                </label>
                <textarea
                    id="comments"
                    name="comments"
                    rows={3}
                    value={formData.comments}
                    onChange={handleChange}
                    placeholder={t("commentsPlaceholder")}
                    className={`w-full border rounded-lg px-3.5 py-2 text-sm focus:outline-none focus:ring-2 transition-all resize-none ${inputBg}`}
                />
            </div>

            {/* Submit Action */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="pt-2">
                    <button
                        type="button"
                        onClick={onCancel}
                        disabled={loading}
                        className={`w-full font-semibold py-2.5 px-4 rounded-lg text-xs tracking-wide transition-all shadow-md focus:outline-none focus:ring-2 ${cancelBtnClass}`}
                    >
                        {t("cancel")}
                    </button>
                </div>
                <div className="pt-2">
                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white font-semibold py-2.5 px-4 rounded-lg text-xs tracking-wide transition-all shadow-md focus:outline-none focus:ring-2 focus:ring-blue-400"
                    >
                        {loading ? t("validating") : t("submit")}
                    </button>
                </div>
            </div>
        </form>
    );
}