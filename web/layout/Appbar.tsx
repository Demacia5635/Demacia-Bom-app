import { BookOpen, SidebarIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { useThemeSync } from "../hooks/useThemeSync";
import AccountButton from "./AccountButton";
import { useSession } from "../auth/auth";
import { extensionVersionLabel, useExtensionVersions } from "../util/versions/extensionVersions";
import ThemePicker from "../../shared/theme/ThemePicker";
import LanguageSwitch from "./LanguageSwitch";
import { strings } from "./layout.strings";
import { isRtl, useLanguage } from "../../shared/i18n/language";
import { useServerDown } from "../util/serverStatus";

// The running build's version (vite.config.ts). Not defined in the extension's
// build, which doesn't use this bar.
const APP_VERSION = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "";

export const Appbar: React.FC<{ onOpenDrawer: () => void, title?: string, isSidebar?: boolean }> = ({ onOpenDrawer, title = "Demacia PIM", isSidebar = true }) => {
    const { isLight, theme, setTheme } = useThemeSync();
    const extensionLabel = extensionVersionLabel(useExtensionVersions());
    const session = useSession();
    const t = strings.useT();
    const rtl = isRtl(useLanguage());
    // While the server is updating / waking up, the notice covers the page
    // under this bar (ServerUpdatingScreen, z-[100000]); the bar goes above it
    // so the theme picker's popup (and the bar's other menus) still open.
    // Only then: normally dialogs cover the bar.
    const serverDown = useServerDown().down !== null;

    const headerBg = isLight 
        ? "bg-white border-zinc-200 text-zinc-900 shadow-sm" 
        : "bg-gray-900 border-gray-800 text-gray-100 shadow-md";
    
    const buttonHover = isLight 
        ? "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100" 
        : "text-gray-300 hover:text-white hover:bg-gray-800";
        
    const titleColor = isLight ? "text-zinc-900" : "text-gray-100";
    const versionColor = isLight ? "text-zinc-500" : "text-gray-400";

    // ENG | עבר and Tutorials stay at the top LEFT in both languages (as in the
    // extension panel), so the switch is always in the same place; the rest
    // of the bar mirrors in Hebrew. Right to left, the bar's last item is the leftmost.
    const leftCorner = (
        <>
            <LanguageSwitch hoverClassName={buttonHover} />
            {/* How to use each page (signed-in members only). Phones: the icon alone. */}
            {session && (
                <Link to="/tutorials" title={t("tutorials")} className={`flex items-center gap-1.5 p-2 sm:px-2 sm:py-1 rounded-md text-sm font-medium transition-colors ${buttonHover}`}>
                    <BookOpen className="w-4 h-4" aria-hidden="true" />
                    <span className="hidden sm:inline">{t("tutorials")}</span>
                </Link>
            )}
        </>
    );

    return (
        <header className={`print:hidden h-12 border-b px-2 sm:px-4 grid grid-cols-[auto_minmax(0,1fr)_auto] sm:grid-cols-[1fr_auto_1fr] items-center gap-2 sticky top-0 ${serverDown ? "z-[100001]" : "z-35"} transition-colors duration-200 ${headerBg}`}>
            <div className="flex items-center gap-1 min-w-0">
                {isSidebar && (
                    <button
                        onClick={onOpenDrawer}
                        aria-label={t("openSidebar")}
                        className={`p-2 sm:p-1 rounded-md transition-colors focus:outline-none ${buttonHover}`}>
                        <SidebarIcon className="w-5 h-5" />
                    </button>
                )}
                {!rtl && leftCorner}
            </div>

            {/* Phones: the sides keep their size and the title gives way (cut short). */}
            <h1 className={`min-w-0 overflow-hidden justify-center text-base font-bold tracking-wider flex items-baseline gap-2 whitespace-nowrap ${titleColor}`}>
                {title}
                {APP_VERSION && (
                    <span className={`text-xs font-medium tracking-normal ${versionColor}`}>
                        {/* Opens "What's new" (every website version's update log). */}
                        <Link to="/whatsnew" title={t("whatsNew")} className="hover:underline hover:text-blue-500">
                            v{APP_VERSION}
                        </Link>
                        {/* The extension's version, on wider screens (phones: on the What's new page): opens its release notes. */}
                        {extensionLabel && (
                            <span className="hidden sm:inline">
                                {" · "}
                                <Link to="/whatsnew/extension" title={t("whatsNewExtension")} className="hover:underline hover:text-blue-500">
                                    {extensionLabel}
                                </Link>
                            </span>
                        )}
                    </span>
                )}
            </h1>

            <div className="flex items-center justify-end gap-1 sm:gap-2 min-w-0">
                {/* Sign in with Google / the signed-in person (util/auth.ts). */}
                <AccountButton />
                <ThemePicker
                    value={theme}
                    onChange={setTheme}
                    buttonClassName={`p-2 sm:p-1.5 rounded-md transition-colors ${buttonHover}`}
                />
                {/* Right to left: Tutorials, then the switch at the very left edge. */}
                {rtl && (
                    <div dir="ltr" className="flex items-center gap-1">
                        {leftCorner}
                    </div>
                )}
            </div>
        </header>
    );
};