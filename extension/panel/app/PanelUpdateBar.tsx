/** "A new version of the panel is ready. [Reload]" while there's work in progress (panelUpdate.ts). */
import { newVersionText, reloadPanel, usePanelUpdate } from "./panelUpdate";
import { useLanguage } from "../i18n/language";
import { tApp } from "../i18n/texts/app";

export default function PanelUpdateBar() {
  const build = usePanelUpdate();
  useLanguage();
  if (!build) return null;
  return (
    <div className="panel-update-bar flex items-center gap-3 px-4 py-2 text-xs bg-blue-600/15 border-b border-blue-600/40">
      <span>{newVersionText()}</span>
      <button
        type="button"
        onClick={() => reloadPanel(build)}
        className="px-2 py-1 font-semibold rounded-md bg-blue-600 hover:bg-blue-500 text-white"
      >
        {tApp("reload")}
      </button>
    </div>
  );
}
