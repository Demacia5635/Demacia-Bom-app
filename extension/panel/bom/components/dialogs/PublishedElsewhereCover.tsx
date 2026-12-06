import { createPortal } from "react-dom";
import type { BomModel } from "../../../../../shared/util/misc/models";
import { useLanguage } from "../../../i18n/language";
import { tBomUi as t } from "../../../i18n/texts/bomComponents";

/**
 * Covers the whole panel when this assembly was already published from
 * another workspace or version of its Onshape document: the server keeps one
 * BOM per assembly and refuses a second one (409 ASSEMBLY_PUBLISHED_ELSEWHERE),
 * so nothing here should be tried. Wording approved by the user.
 */
export default function PublishedElsewhereCover({
  bom,
  publishedUrl,
  onOpen,
}: {
  /** The saved record, from the other workspace / version. */
  bom: Pick<BomModel, "name" | "catalogNumber">;
  /** The Onshape page of the workspace / version it was published from. */
  publishedUrl: string | null;
  onOpen: () => void;
}) {
  useLanguage();
  const name = String(bom.name ?? "").trim() || t("elsewhereThisAssembly");
  const catalog = String(bom.catalogNumber ?? "").trim();
  const who = catalog ? `${catalog} (${name})` : name;
  return createPortal(
    <div
      className="published-elsewhere-cover"
      role="alertdialog"
      aria-modal="true"
      aria-label={t("elsewhereLabel")}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 2147483000,
        background: "rgba(127, 29, 29, 0.97)",
        color: "#fff",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: 16,
        padding: 24,
        textAlign: "center",
      }}
    >
      <div style={{ fontSize: 36, lineHeight: 1 }} aria-hidden="true">
        ⛔
      </div>
      <p style={{ maxWidth: 420, fontSize: 15, lineHeight: 1.5, fontWeight: 600 }}>
        {t("elsewhereText", { who })}
      </p>
      {publishedUrl && (
        <button
          type="button"
          onClick={onOpen}
          style={{
            background: "#fff",
            color: "#7f1d1d",
            border: "none",
            borderRadius: 8,
            padding: "8px 16px",
            fontWeight: 700,
            cursor: "pointer",
          }}
        >
          {t("elsewhereOpen")}
        </button>
      )}
    </div>,
    document.body
  );
}
