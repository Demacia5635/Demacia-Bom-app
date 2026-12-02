/** "A new version of the panel is ready. [Reload]" while there's work in progress (panelUpdate.ts). */
import { NEW_VERSION_TEXT, reloadPanel, usePanelUpdate } from "./panelUpdate";

export default function PanelUpdateBar() {
  const build = usePanelUpdate();
  if (!build) return null;
  return (
    <div className="panel-update-bar flex items-center gap-3 px-4 py-2 text-xs bg-blue-600/15 border-b border-blue-600/40">
      <span>{NEW_VERSION_TEXT}</span>
      <button
        type="button"
        onClick={() => reloadPanel(build)}
        className="px-2 py-1 font-semibold rounded-md bg-blue-600 hover:bg-blue-500 text-white"
      >
        Reload
      </button>
    </div>
  );
}
