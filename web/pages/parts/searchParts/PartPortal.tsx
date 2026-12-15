import { errorNote } from "../../../util/errorToast";
import React, { useState, useRef, type ChangeEvent, type FormEvent } from "react";
import { downloadDriveFile, fetchFromApi } from "../../../../shared/util/api/ApiService";
import { AuthenticatedImage } from "../../../../shared/components/AuthenticatedImage";
import { useThemeSync } from "../../../hooks/useThemeSync";
import { isPurchasedPart, type PartModel, type BomModel } from "../../../../shared/util/misc/models";
import { useNavigate } from "react-router-dom";
import { createPortal } from "react-dom";
import { recordImageSrc } from "../../../../shared/util/parts/recordImage";
import { openOnshape } from "../../../../shared/util/misc/openExternal";
import { onshapeLinkFor } from "../../../util/onshapeLink";
import ImageLightbox from "../../../../shared/components/ImageLightbox";
import { useThemeClasses } from "../../../hooks/useThemeClasses";
import { showToast } from "../../../../shared/util/misc/toast";
import CopyButton from "../../../components/CopyButton";
import { copyToClipboard, partLink } from "../../../util/clipboard";
import { Link2 } from "lucide-react";
import { driveFileAttrs } from "../../../../shared/util/parts/driveLinks";
import { revisionLabel } from "../../../util/partRevision";
import { useSession } from "../../../auth/auth";
import { kgToGrams } from "../../../util/mass";
import { PART_PORTAL_FIELDS } from "../../../util/partEditFields";
import { localeOf } from "../../../../shared/i18n/language";
import { strings } from "./searchParts.strings";
import { STANDARD_PART_ENGINEER } from "../../../util/standardItems";

/**
 * The fields this form edits. Everything else (files, Onshape IDs, …) belongs to
 * the extension's publish; the revision is the server's (raised on each change).
 */
const EDITABLE_FIELDS = PART_PORTAL_FIELDS;

/** `onSaved`: called with the part as saved, so the page behind can show the new values. */
const PartPortal: React.FC<{ part: PartModel; onSaved?: (part: PartModel) => void }> = ({ part, onSaved }) => {
    const t = strings.useT();
    const { isLight } = useThemeSync();
    const theme = useThemeClasses();
    const navigate = useNavigate();

    // Bought parts (a vendor, Onshape Standard Content, or marked standard in the
    // extension) are locked, as in the extension.
    // A part with no vendor field at all isn't one.
    // Signed out, nothing can be changed (only looked at).
    const session = useSession();
    const bought = isPurchasedPart(part);
    const locked = bought || !session;
    /** Why the card can't be edited (shown at the top), or null. */
    const lockNote = !session
        ? t(bought ? "signInToEditItem" : "signInToEdit")
        : bought
            ? t("standardLocked")
            : null;
    const [formData, setFormData] = useState<PartModel>({ ...part });
    const [isSaving, setIsSaving] = useState(false);
    const [saveError, setSaveError] = useState<string | null>(null);
    const [saved, setSaved] = useState(false);
    const [enlargedImageSrc, setEnlargedImageSrc] = useState<string | null>(null);

    // Linked BOM states
    const [isCheckingBoms, setIsCheckingBoms] = useState(false);
    const [linkedBoms, setLinkedBoms] = useState<BomModel[]>([]);
    const [isBomModalOpen, setIsBomModalOpen] = useState(false);

    // The values as last loaded or saved, to send only what was changed since.
    const savedValuesRef = useRef<PartModel>(part);

    // Another part is another dialog: callers key it by part id, so the form
    // starts from that part (state above) without resetting it here.

    const handleChange = (
        e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
    ) => {
        const { name, value, type } = e.target;
        setFormData((prev) => ({
            ...prev,
            [name]: type === "number" ? (value === "" ? undefined : Number(value)) : value,
        }));
        setSaved(false);
    };

    const handleUpsert = async (e: FormEvent) => {
        e.preventDefault();
        if (locked) return; // bought parts are edited in the extension (Enter in a field would submit)
        setIsSaving(true);
        setSaveError(null);
        setSaved(false);

        try {
            // Only the edited fields that changed: the rest of the record (e.g. a
            // publish from the extension while this was open) is left as it is.
            const changes = Object.fromEntries(
                EDITABLE_FIELDS.filter((k) => formData[k] !== savedValuesRef.current[k]).map((k) => [k, formData[k]])
            );
            if (Object.keys(changes).length > 0) {
                // Same server as every other request (localhost:5050 when run locally).
                const reply = await fetchFromApi<PartModel | null>(`/db/part/id/${encodeURIComponent(part.id)}`, {
                    method: "POST",
                    body: JSON.stringify(changes),
                });
                // The server raises the revision on a change: show the new one.
                const revision = reply && "revision" in reply ? { revision: reply.revision } : {};
                savedValuesRef.current = { ...savedValuesRef.current, ...changes, ...revision };
                setFormData((prev) => ({ ...prev, ...revision }));
                onSaved?.(savedValuesRef.current);
            }
            setSaved(true);
        } catch (err: any) {
            setSaveError(errorNote(strings.t("partNotSaved"), err, "Saving a part"));
        } finally {
            setIsSaving(false);
        }
    };

    // Handler to find and navigate to linked BOMs with fallback endpoint support & detailed logging
    const handleLinkedBomClick = async () => {
        if (!part?.id) return;
        setIsCheckingBoms(true);
        try {
            const allBoms = await fetchFromApi<BomModel[]>(`/db/bom/all`);

            const matchingBoms = (allBoms || []).filter((bom) => 
                bom.parts?.some((p) => p.partID === part.id)
            );

            if (matchingBoms.length === 1) {
                navigate(`/bom/${matchingBoms[0].id}`);
            } else if (matchingBoms.length > 1) {
                setLinkedBoms(matchingBoms);
                setIsBomModalOpen(true);
            } else {
                showToast(strings.t(bought ? "itemNotLinked" : "notLinked"), "info");
            }
        } catch (err) {
            console.error("Failed to fetch BOM list for linked assembly lookup:", err);
            showToast(strings.t("linkedFailed"), "error");
        } finally {
            setIsCheckingBoms(false);
        }
    };

    // Image from the saved record (Google Drive); no Onshape fallback.
    const avatarUrl = recordImageSrc(formData as any);

    // Dynamic theme classes
    const labelColor = isLight ? "text-zinc-600" : "text-zinc-500";
    const inputBg = isLight ? "bg-zinc-50 border-zinc-300 text-zinc-900 placeholder-zinc-500 focus:ring-blue-600/50" : "bg-zinc-950 border-zinc-800 text-white placeholder-zinc-600 focus:ring-blue-500/50";
    const cardBg = isLight ? "bg-zinc-50 border-zinc-200" : "bg-zinc-950 border-zinc-800/80";
    const subInputBg = isLight ? "bg-white border-zinc-300 text-zinc-900 focus:ring-blue-600/50" : "bg-zinc-900 border-zinc-800 text-zinc-100 focus:ring-blue-500/50";
    // Locked (a standard part, or signed out): the fields read as text, not inputs.
    const readOnlyField = "bg-transparent border-transparent cursor-default focus:ring-0 px-0";
    const fieldBg = locked ? readOnlyField : subInputBg;
    const nameBg = locked ? `${readOnlyField} ${isLight ? "text-zinc-900" : "text-white"}` : inputBg;
    const commentsColor = isLight ? "text-zinc-700 italic" : "text-zinc-300 italic";

    return (
        <div className={`w-full max-w-4xl border rounded-2xl p-4 sm:p-8 space-y-6 my-auto max-h-[calc(100dvh-1rem)] sm:max-h-[90vh] overflow-y-auto overscroll-contain transition-colors duration-200 ${theme.raisedCard}`}>
            {/* Header */}
            <div className={`flex items-start justify-between gap-4 border-b pb-5 ${theme.border}`}>
                <div className="flex items-center gap-5 w-full">
                    <div 
                        onClick={() => setEnlargedImageSrc(avatarUrl || "FAILED")}
                        className={`w-24 h-24 shrink-0 border rounded-xl overflow-hidden flex items-center justify-center shadow-inner cursor-pointer hover:opacity-80 transition-opacity ${theme.imageBox}`}
                        title={t("clickToEnlarge")}
                    >
                        {avatarUrl ? (
                            <AuthenticatedImage
                                src={avatarUrl}
                                alt={formData.name || t(bought ? "itemAvatar" : "partAvatar")}
                                className="w-full h-full object-cover"
                            />
                        ) : (
                            <span className={`text-[10px] font-mono ${isLight ? "text-zinc-500" : "text-zinc-600"}`}>{t("noImage")}</span>
                        )}
                    </div>

                    <div className="flex-1 space-y-2">
                        <div className="space-y-1">
                            <label className={`text-[10px] font-semibold uppercase tracking-wider block ${labelColor}`}>
                                {t(bought ? "itemName" : "partName")}
                            </label>
                            <input
                                type="text"
                                name="name"
                                value={formData.name || ""}
                                onChange={handleChange}
                                disabled={locked}
                                placeholder={t(bought ? "itemNamePlaceholder" : "partNamePlaceholder")}
                                className={`w-full border rounded-lg px-3.5 py-2 text-lg font-bold focus:outline-none focus:ring-2 ${nameBg}`}
                            />
                        </div>
                    </div>
                </div>
            </div>

            {saveError && (
                <div className="p-3.5 bg-red-900/40 border border-red-500/50 rounded-xl text-xs text-red-200">
                    {saveError}
                </div>
            )}

            {lockNote && (
                <p role="note" className={`-mt-2 rounded-lg border px-3 py-2 text-xs font-medium ${isLight ? "border-amber-300 bg-amber-50 text-amber-800" : "border-amber-500/40 bg-amber-500/10 text-amber-300"}`}>
                    {lockNote}
                </p>
            )}

            <form onSubmit={handleUpsert} className="space-y-6">
                {/* Row 1: Catalog Number & Revision & Engineer */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className={`border rounded-xl p-3.5 space-y-1.5 ${cardBg}`}>
                        <label className={`text-[10px] font-semibold uppercase tracking-wider flex items-center ${labelColor}`}>
                            {t("catalogNumber")}
                            {formData.catalogNumber && <CopyButton text={formData.catalogNumber} what={t("catalogNumberWhat")} onHover={false} />}
                        </label>
                        <input
                            type="text"
                            name="catalogNumber"
                            value={formData.catalogNumber || ""}
                            disabled={locked}
                            onChange={handleChange}
                            placeholder={t("catalogPlaceholder")}
                            className={`w-full border rounded-lg px-3 py-1.5 text-xs font-mono focus:outline-none focus:ring-2 ${fieldBg}`}
                        />
                    </div>

                    <div className={`border rounded-xl p-3.5 space-y-1.5 ${cardBg}`}>
                        <label className={`text-[10px] font-semibold uppercase tracking-wider block ${labelColor}`}>
                            {t("revision")}
                        </label>
                        {/* Kept by the server: raised each time the part's data changes. */}
                        <div
                            title={t(bought ? "itemRevisionTitle" : "revisionTitle")}
                            className={`px-3 py-1.5 text-xs font-semibold tabular-nums ${theme.textValue}`}
                        >
                            {revisionLabel(formData) || "—"}
                        </div>
                    </div>

                    <div className={`border rounded-xl p-3.5 space-y-1.5 ${cardBg}`}>
                        <label className={`text-[10px] font-semibold uppercase tracking-wider block ${labelColor}`}>
                            {t("engineer")}
                        </label>
                        <input
                            type="text"
                            name="engineer"
                            // A locked card only shows it: the stored "Standard Part" reads as the item term.
                            value={locked && formData.engineer === STANDARD_PART_ENGINEER ? t("standardItemEngineer") : formData.engineer || ""}
                            disabled={locked}
                            onChange={handleChange}
                            placeholder={t("engineerPlaceholder")}
                            className={`w-full border rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-2 ${fieldBg}`}
                        />
                    </div>
                </div>

                {/* Row 2: Material & Mass & Price */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className={`border rounded-xl p-3.5 space-y-1.5 ${cardBg}`}>
                        <label className={`text-[10px] font-semibold uppercase tracking-wider block ${labelColor}`}>
                            {t("material")}
                        </label>
                        <input
                            type="text"
                            name="material"
                            value={formData.material || ""}
                            disabled={locked}
                            onChange={handleChange}
                            placeholder={t("materialPlaceholder")}
                            className={`w-full border rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-2 ${fieldBg}`}
                        />
                    </div>

                    <div className={`border rounded-xl p-3.5 space-y-1.5 ${cardBg}`}>
                        <label className={`text-[10px] font-semibold uppercase tracking-wider block ${labelColor}`}>
                            {t("mass")}
                        </label>
                        {/* From Onshape only (saved by Publish BOM): shown, never edited here. */}
                        <div
                            title={t("massTitle")}
                            className={`px-3 py-1.5 text-xs tabular-nums ${theme.textValue}`}
                        >
                            {kgToGrams(part.mass) ? kgToGrams(part.mass).toLocaleString(localeOf()) : "—"}
                        </div>
                    </div>

                    <div className={`border rounded-xl p-3.5 space-y-1.5 ${cardBg}`}>
                        <label className={`text-[10px] font-semibold uppercase tracking-wider block ${labelColor}`}>
                            {t("price")}
                        </label>
                        <input
                            type="number"
                            step="any"
                            name="price"
                            value={formData.price ? formData.price : ""}
                            disabled={locked}
                            onChange={handleChange}
                            placeholder="—"
                            className={`w-full border rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-2 ${fieldBg}`}
                        />
                    </div>
                </div>

                {/* Row 3: Links & Media Keys (4 Cards Layout) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div className={`border rounded-xl p-3.5 space-y-1.5 ${cardBg}`}>
                        <label className={`text-[10px] font-semibold uppercase tracking-wider block ${labelColor}`}>
                            {t("onshapeUrl")}
                        </label>
                        <button
                            type="button"
                            disabled={!onshapeLinkFor(part)}
                            onClick={() => openOnshape(onshapeLinkFor(part))}
                            className="mx-auto px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-medium disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                            {t("openOnshape")}
                        </button>
                    </div>

                    <div className={`border rounded-xl p-3.5 space-y-1.5 ${cardBg}`}>
                        <label className={`text-[10px] font-semibold uppercase tracking-wider block ${labelColor}`}>
                            {t("stlLink")}
                        </label>
                        <button
                            type="button"
                            disabled={!part.stlLink}
                            {...driveFileAttrs(part.stlLink, "STL")}
                            onClick={() => part.stlLink && downloadDriveFile(part.stlLink, `${part.name || "part"}.stl`)}
                            className="mx-auto px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-medium disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                            {t("downloadStl")}
                        </button>
                    </div>

                    <div className={`border rounded-xl p-3.5 space-y-1.5 ${cardBg}`}>
                        <label className={`text-[10px] font-semibold uppercase tracking-wider block ${labelColor}`}>
                            {t("parasolidLink")}
                        </label>
                        <button
                            type="button"
                            disabled={!part.parasolidLink}
                            {...driveFileAttrs(part.parasolidLink, "Parasolid")}
                            onClick={() => part.parasolidLink && downloadDriveFile(part.parasolidLink, `${part.name || "part"}.x_t`)}
                            className="mx-auto px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-medium disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                            {t("downloadParasolid")}
                        </button>
                    </div>

                    <div className={`border rounded-xl p-3.5 space-y-1.5 ${cardBg}`}>
                        <label className={`text-[10px] font-semibold uppercase tracking-wider block ${labelColor}`}>
                            {t("linkedAssembly")}
                        </label>
                        <button
                            type="button"
                            onClick={handleLinkedBomClick}
                            disabled={isCheckingBoms}
                            className="mx-auto px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-xs font-medium disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                            {isCheckingBoms ? t("checking") : t("viewLinkedBom")}
                        </button>
                    </div>
                </div>

                {/* Expanded Description Section */}
                <div className={`border rounded-xl p-4 space-y-1.5 ${cardBg}`}>
                    <label className={`text-[10px] font-semibold uppercase tracking-wider block ${labelColor}`}>
                        {t("description")}
                    </label>
                    <textarea
                        name="description"
                        rows={3}
                        value={formData.description || ""}
                        onChange={handleChange}
                        disabled={locked}
                        placeholder={t(bought ? "itemDescriptionPlaceholder" : "descriptionPlaceholder")}
                        className={`w-full border rounded-lg p-3 text-xs ${isLight ? "placeholder-zinc-500" : "placeholder-zinc-400"} focus:outline-none focus:ring-2 focus:ring-blue-500/50 resize-y ${fieldBg} ${theme.textValue}`}
                    />
                </div>

                {/* Expanded Comments Section */}
                <div className={`border rounded-xl p-4 space-y-1.5 ${cardBg}`}>
                    <label className={`text-[10px] font-semibold uppercase tracking-wider block ${labelColor}`}>
                        {t("comments")}
                    </label>
                    <textarea
                        name="comments"
                        rows={4}
                        value={formData.comments || ""}
                        onChange={handleChange}
                        disabled={locked}
                        placeholder={t("commentsPlaceholder")}
                        className={`w-full border rounded-lg p-3 text-xs ${isLight ? "placeholder-zinc-500" : "placeholder-zinc-400"} focus:outline-none focus:ring-2 focus:ring-blue-500/50 resize-y ${fieldBg} ${commentsColor}`}
                    />
                </div>

                {/* Footer Actions */}
                {/* Onshape opens from its card, next to the STL / Parasolid downloads. */}
                <div className={`flex flex-col sm:flex-row items-center justify-between gap-4 pt-3 border-t ${theme.border}`}>
                    {/* A link that opens this part's Part Portal (QW5). */}
                    <button
                        type="button"
                        onClick={() => void copyToClipboard(partLink(part.id), t("linkWhat"))}
                        className={`w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold border ${theme.border} ${theme.textValue} hover:bg-zinc-500/10`}
                    >
                        <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                        {t("copyLink")}
                    </button>
                    {/* Nothing to save on a locked card (the note above says why). */}
                    {!locked && (
                    <div className="flex items-center gap-3 w-full sm:w-auto">
                        <button
                            type="submit"
                            disabled={isSaving || locked}
                            className="flex-1 sm:flex-none px-5 py-2 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-lg text-xs font-semibold tracking-wide transition-all shadow-md"
                        >
                            {isSaving ? t("saving") : saved ? t("saved") : t(bought ? "saveItem" : "savePart")}
                        </button>
                    </div>
                    )}
                </div>
            </form>

            {/* Enlarged Image Preview Overlay Modal */}
            <ImageLightbox src={enlargedImageSrc} onClose={() => setEnlargedImageSrc(null)} />

            {/* Multiple Linked BOMs Selection Modal */}
            {isBomModalOpen && createPortal(
                <div 
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-[999999] flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
                    onClick={() => setIsBomModalOpen(false)}
                >
                    <div 
                        className={`w-full max-w-lg border rounded-2xl p-6 shadow-2xl space-y-4 ${theme.raisedCard}`}
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between border-b pb-3 border-zinc-800">
                            <h3 className="text-lg font-bold">{t(bought ? "linkedBomsItem" : "linkedBoms")}</h3>
                            <button
                                type="button"
                                onClick={() => setIsBomModalOpen(false)}
                                className="px-2.5 py-1 bg-zinc-800 hover:bg-zinc-700 text-zinc-300 rounded-lg text-xs font-semibold"
                            >
                                <span aria-hidden="true">✕</span> {t("close")}
                            </button>
                        </div>
                        <p className={`text-xs ${isLight ? "text-zinc-600" : "text-zinc-400"}`}>
                            {t(bought ? "usedInManyItem" : "usedInMany")}
                        </p>
                        <div className="space-y-2 max-h-64 overflow-y-auto">
                            {linkedBoms.map((bom) => (
                                <div
                                    key={bom.id}
                                    onClick={() => {
                                        setIsBomModalOpen(false);
                                        navigate(`/bom/${bom.id}`);
                                    }}
                                    className={`p-3 border rounded-xl cursor-pointer transition-colors flex items-center justify-between ${isLight ? "bg-zinc-50 hover:bg-zinc-100 border-zinc-200" : "bg-zinc-950 hover:bg-zinc-800 border-zinc-800"}`}
                                >
                                    <div>
                                        <p className="font-semibold text-sm">{bom.name ? <bdi>{bom.name}</bdi> : t("unnamedAssembly")}</p>
                                        <p className={`text-xs ${isLight ? "text-zinc-500" : "text-zinc-400 font-mono"}`}>{t("catalogNo")} {bom.catalogNumber ? <bdi dir="ltr">{bom.catalogNumber}</bdi> : t("notAvailable")}</p>
                                    </div>
                                    <span className="text-xs font-bold text-blue-500">{t("viewBom")}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
};

export default PartPortal;