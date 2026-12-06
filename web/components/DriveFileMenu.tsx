import { useEffect, useState } from "react";
import { openInDrive } from "../../shared/util/parts/driveLinks";
import { closeMenuOnOutsideEvents } from "../../shared/table/hooks/useRowContextMenu";
import { strings } from "./components.strings";

interface DriveMenuState {
  x: number;
  y: number;
  fileId: string;
  /** "" when the element names none ("file"). */
  label: string;
}

/**
 * The website's "Open … in Google Drive" right-click menu, for any element
 * marked with driveFileAttrs (saved images, Part Portal's STL / Parasolid
 * buttons). Mounted once (MainLayout). A page's own right-click menu (the BOM
 * and work-order tables) handles the event first and adds the item itself
 * (DriveMenuItem).
 */
export default function DriveFileMenu() {
  const [menu, setMenu] = useState<DriveMenuState | null>(null);

  useEffect(() => {
    const onContextMenu = (e: MouseEvent) => {
      if (e.defaultPrevented) return;
      const el = (e.target as Element | null)?.closest?.("[data-drive-file-id]");
      const fileId = el?.getAttribute("data-drive-file-id");
      if (!fileId) {
        setMenu(null);
        return;
      }
      e.preventDefault();
      setMenu({ x: e.clientX, y: e.clientY, fileId, label: el?.getAttribute("data-drive-file-label") || "" });
    };
    document.addEventListener("contextmenu", onContextMenu);
    return () => document.removeEventListener("contextmenu", onContextMenu);
  }, []);

  // Open, it closes on a press outside it, Escape, scrolling and resizing.
  const isOpen = menu !== null;
  useEffect(() => {
    if (!isOpen) return;
    return closeMenuOnOutsideEvents(() => setMenu(null));
  }, [isOpen]);

  if (!menu) return null;
  return (
    <div className="context-menu drive-file-menu" style={{ top: menu.y, left: menu.x }} onClick={(e) => e.stopPropagation()}>
      <DriveMenuItem label={menu.label} fileId={menu.fileId} onDone={() => setMenu(null)} />
    </div>
  );
}

/** "Open <label> in Google Drive"; greyed out without a file. */
export function DriveMenuItem({ label, fileId, onDone }: { label: string; fileId: string | null | undefined; onDone: () => void }) {
  const t = strings.useT();
  const shown = label || t("driveFile");
  return (
    <button
      type="button"
      disabled={!fileId}
      title={fileId ? undefined : t("driveNone", { label: shown })}
      onClick={() => {
        if (fileId) openInDrive(fileId);
        onDone();
      }}
    >
      {t("driveOpen", { label: shown })}
    </button>
  );
}
