import { useEffect } from "react";
import { createPortal } from "react-dom";
import { SHORTCUT_HELP } from "../../hooks/shortcuts";
import { useLanguage } from "../../../i18n/language";
import { tBomUi as t } from "../../../i18n/texts/bomComponents";
import { tCommon } from "../../../i18n/texts/common";

/** The "?" list of keyboard shortcuts, styled like the Publish dialog. */
export default function ShortcutsHelp({ onClose }: { onClose: () => void }) {
  useLanguage();
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div className="publish-modal-overlay" onClick={onClose}>
      <div className="publish-modal" role="dialog" aria-modal="true" aria-label={t("keysLabel")} onClick={(e) => e.stopPropagation()}>
        <div className="publish-modal-header">
          <h2>{t("keysLabel")}</h2>
        </div>
        <table className="w-full text-sm mt-3 mb-4">
          <tbody>
            {SHORTCUT_HELP.map((s) => (
              <tr key={s.keys}>
                <td className="py-1 pe-4 whitespace-nowrap">
                  <kbd className="rounded border border-zinc-600 px-1.5 py-0.5 text-xs" dir="ltr">{s.keys}</kbd>
                </td>
                <td className="py-1 text-zinc-400">{s.what}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="publish-modal-actions">
          <button type="button" className="publish-btn-secondary" onClick={onClose} autoFocus>
            {tCommon("close")}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
