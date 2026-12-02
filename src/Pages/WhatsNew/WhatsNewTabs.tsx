import { NavLink } from "react-router-dom";
import { useThemeSync } from "../../util/misc/useThemeSync";

/** "Website | Extension" under the What's new heading: the website's notes or the extension's. */
export default function WhatsNewTabs() {
  const { isLight } = useThemeSync();
  const base = "px-3 py-1.5 text-sm font-medium rounded-md transition-colors";
  const active = isLight ? "bg-white text-zinc-900 shadow-sm" : "bg-zinc-800 text-white";
  const idle = isLight ? "text-zinc-600 hover:text-zinc-900" : "text-zinc-400 hover:text-white";
  const tab = ({ isActive }: { isActive: boolean }) => `${base} ${isActive ? active : idle}`;
  return (
    <nav aria-label="Whose notes" className={`inline-flex gap-1 rounded-lg p-1 ${isLight ? "bg-zinc-200" : "bg-zinc-900"}`}>
      <NavLink to="/whatsnew" end className={tab}>
        Website
      </NavLink>
      <NavLink to="/whatsnew/extension" className={tab}>
        Extension
      </NavLink>
    </nav>
  );
}
