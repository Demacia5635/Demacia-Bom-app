import { SidebarIcon } from "lucide-react";
import { Link } from "react-router-dom";
import { useThemeSync } from "../hooks/useThemeSync";
import AccountButton from "./AccountButton";
import { extensionVersionLabel, useExtensionVersions } from "../util/versions/extensionVersions";

// The running build's version (vite.config.ts). Not defined in the extension's
// build, which doesn't use this bar.
const APP_VERSION = typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "";

export const Appbar: React.FC<{ onOpenDrawer: () => void, title?: string, isSidebar?: boolean }> = ({ onOpenDrawer, title = "Bom App", isSidebar = true }) => {
    const { isLight, toggleTheme } = useThemeSync();
    const extensionLabel = extensionVersionLabel(useExtensionVersions());

    const headerBg = isLight 
        ? "bg-white border-zinc-200 text-zinc-900 shadow-sm" 
        : "bg-gray-900 border-gray-800 text-gray-100 shadow-md";
    
    const buttonHover = isLight 
        ? "text-zinc-600 hover:text-zinc-900 hover:bg-zinc-100" 
        : "text-gray-300 hover:text-white hover:bg-gray-800";
        
    const titleColor = isLight ? "text-zinc-900" : "text-gray-100";
    const versionColor = isLight ? "text-zinc-500" : "text-gray-400";

    return (
        <header className={`print:hidden h-12 border-b px-2 sm:px-4 grid grid-cols-[1fr_auto_1fr] items-center gap-2 sticky top-0 z-35 transition-colors duration-200 ${headerBg}`}>
            <div className="flex items-center">
                {isSidebar && (
                    <button
                        onClick={onOpenDrawer}
                        aria-label="Open Sidebar"
                        className={`p-2 sm:p-1 rounded-md transition-colors focus:outline-none ${buttonHover}`}>
                        <SidebarIcon className="w-5 h-5" />
                    </button>
                )}
            </div>

            <h1 className={`text-base font-bold tracking-wider flex items-baseline gap-2 whitespace-nowrap ${titleColor}`}>
                {title}
                {APP_VERSION && (
                    <span className={`text-xs font-medium tracking-normal ${versionColor}`}>
                        {/* Opens "What's new" (every website version's update log). */}
                        <Link to="/whatsnew" title="What's new" className="hover:underline hover:text-blue-500">
                            v{APP_VERSION}
                        </Link>
                        {/* The extension's version, on wider screens (phones: on the What's new page): opens its release notes. */}
                        {extensionLabel && (
                            <span className="hidden sm:inline">
                                {" · "}
                                <Link to="/whatsnew/extension" title="What's new in the extension" className="hover:underline hover:text-blue-500">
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
                <button
                    type="button"
                    onClick={toggleTheme}
                    aria-label="Toggle Theme"
                    className={`p-2 sm:p-1.5 rounded-md text-sm transition-colors ${buttonHover}`}
                >
                    {isLight ? "🌙" : "☀️"}
                </button>
            </div>
        </header>
    );
};