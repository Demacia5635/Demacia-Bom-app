import { HomeIcon, SearchIcon, ClipboardList, Package, X, Activity, HeartPulse, PackageX, ShieldCheck, Server, Factory, HardDrive, History, GitCompareArrows, ClockAlert, ScrollText, Trash2, type LucideProps } from "lucide-react";
import { type ForwardRefExoticComponent, type RefAttributes } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useThemeSync } from "../hooks/useThemeSync";
import { hasUnsavedEdits } from "../util/saveTracker";
import { leaveWithUnsavedEdits } from "../hooks/useUnsavedEditsGuard";
import { useAdminAccess } from "../auth/adminUnlock";
import { useSession } from "../auth/auth";
import { usePendingDeletes } from "../util/workOrders/pendingDeletes";
import { strings } from "./layout.strings";

type NavIcon = ForwardRefExoticComponent<Omit<LucideProps, "ref"> & RefAttributes<SVGSVGElement>>;

/** The unlisted pages, at the bottom of the sidebar once this browser is unlocked (#/admin). English, like the admin pages. */
const ADMIN_ITEMS: { label: string; path: string; icon: NavIcon }[] = [
    { label: 'Activity', path: '/activity', icon: History },
    { label: 'Change Log', path: '/changes', icon: ScrollText },
    { label: 'Production', path: '/production', icon: Factory },
    { label: 'Revisions', path: '/revisions', icon: GitCompareArrows },
    { label: 'Stale Orders', path: '/stale', icon: ClockAlert },
    // Work orders members asked to delete (badge: how many wait).
    { label: 'Deletes', path: '/deletes', icon: Trash2 },
    { label: 'Files', path: '/files', icon: HardDrive },
    { label: 'Onshape Footprint', path: '/tele', icon: Activity },
    { label: 'Parts in No Assembly', path: '/orphans', icon: PackageX },
    { label: 'Server', path: '/server', icon: Server },
    { label: 'Admin', path: '/admin', icon: ShieldCheck },
];

export const Sidebar: React.FC<{ isOpen: boolean; onClose: () => void }> = ({ isOpen, onClose }) => {
    const t = strings.useT();
    const navigate = useNavigate();
    const location = useLocation();
    const { isLight } = useThemeSync();
    const { allowed: adminAllowed } = useAdminAccess();
    const session = useSession();
    // The Deletes badge: read when the sidebar opens (admin only).
    const pendingDeletes = usePendingDeletes(isOpen && adminAllowed);

    const navItems: { label: string; path: string; icon: NavIcon }[] = [
        { label: t('navHome'), path: '/home', icon: HomeIcon },
        { label: t('navSearchParts'), path: '/partSearch', icon: SearchIcon },
        { label: t('navStandardParts'), path: '/standardParts', icon: Package },
        // Work orders are for signed-in team members.
        ...(session ? [{ label: t('navWorkOrders'), path: '/workorders', icon: ClipboardList }] : []),
        // Problems in the saved data: for every signed-in member (not admin-only).
        ...(session ? [{ label: t('navDataHealth'), path: '/health', icon: HeartPulse }] : []),
    ];

    const handleNavigation = (path: string) => {
        // Edits still on their way (or failed): ask before leaving the page.
        if (path !== location.pathname && hasUnsavedEdits() && !window.confirm(leaveWithUnsavedEdits())) return;
        navigate(path);
        onClose();
    };

    // Theme-based styling variables
    const asideBg = isLight 
        ? "bg-white border-zinc-200 text-zinc-900" 
        : "bg-gray-900 border-gray-800 text-gray-100";

    const headerBg = isLight 
        ? "bg-zinc-50 border-zinc-200 text-zinc-500" 
        : "bg-gray-900/50 border-gray-800 text-gray-300";

    const closeBtnHover = isLight 
        ? "text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100" 
        : "text-gray-400 hover:text-white hover:bg-gray-800";

    const navActive = isLight 
        ? "bg-zinc-100 text-blue-600 font-semibold" 
        : "bg-gray-800 text-indigo-400 font-semibold";

    const navInactive = isLight 
        ? "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900" 
        : "text-gray-300 hover:bg-gray-800 hover:text-indigo-400";

    const iconColor = isLight ? "text-blue-600" : "text-indigo-400";

    return (
        <div className="print:hidden">
            <div
                onClick={onClose}
                className={`fixed inset-0 bg-black/70 z-40 transition-opacity duration-300 
                            ${isOpen ? 'opacity-100 visible' : 'opacity-0 invisible pointer-events-none'}`}
            />
            {/* inert while closed: its buttons can't be reached with Tab off-screen. */}
            <aside inert={!isOpen} className={`h-full fixed top-0 start-0 bottom-0 w-64 border-e shadow-2xl z-50 transform transition-transform duration-300 ease-in-out flex flex-col overflow-y-auto ${asideBg} ${isOpen ? 'translate-x-0' : '-translate-x-full rtl:translate-x-full'}`}>
                
                {/* Header */}
                <div className={`h-12 flex items-center justify-between px-4 border-b ${headerBg}`}>
                    <span className="font-semibold text-xs uppercase tracking-wider">
                        {t("navigation")}
                    </span>
                    <button
                        onClick={onClose}
                        aria-label={t("closeSidebar")}
                        className={`p-1 rounded-md transition-colors ${closeBtnHover}`}>
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Main Nav Items */}
                <nav className="flex-1 px-2 py-3 space-y-1">
                    {navItems.map((item) => {
                        const Icon = item.icon;
                        const isActive = location.pathname === item.path || (item.path === '/home' && location.pathname === '/');

                        return (
                            <button
                                key={item.path}
                                onClick={() => handleNavigation(item.path)}
                                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${isActive ? navActive : navInactive}`}>
                                <Icon className={`w-4 h-4 ${iconColor}`} />
                                <span>{item.label}</span>
                            </button>
                        );
                    })}
                </nav>

                {/* Admin pages (this browser unlocked them at #/admin): at the bottom. */}
                {adminAllowed && (
                    <nav aria-label="Admin pages" lang="en" className={`px-2 pt-2 pb-3 space-y-1 border-t ${isLight ? "border-zinc-200" : "border-gray-800"}`}>
                        <div className={`px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider ${isLight ? "text-zinc-400" : "text-gray-500"}`}>Admin</div>
                        {ADMIN_ITEMS.map((item) => {
                            const Icon = item.icon;
                            const isActive = location.pathname === item.path;
                            return (
                                <button
                                    key={item.path}
                                    onClick={() => handleNavigation(item.path)}
                                    className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm transition-colors ${isActive ? navActive : navInactive}`}>
                                    <Icon className={`w-4 h-4 ${iconColor}`} />
                                    <span>{item.label}</span>
                                    {item.path === "/deletes" && !!pendingDeletes && (
                                        <span className="ms-auto rounded-full bg-amber-500 px-1.5 text-[11px] font-bold leading-5 text-black" aria-label={`${pendingDeletes} waiting`}>
                                            {pendingDeletes}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </nav>
                )}

            </aside>
        </div>
    );
};