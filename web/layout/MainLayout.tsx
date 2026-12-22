import { Suspense, useEffect, useState } from "react";
import { usePageCodeLoading } from "../util/firstLoad";
import { Outlet, useLocation } from "react-router-dom";
import ErrorBoundary from "../components/ErrorBoundary";
import { loadAdminName } from "../../shared/util/api/friendlyError";
import { recordPage, setDebugVersion, startTrail } from "../../shared/util/debug/trail";
import { Appbar } from "./Appbar";
import { Sidebar } from "./Sidebar";
import Toasts from "../components/Toasts";
import SharedNamePrompt from "../auth/SharedNamePrompt";
import { strings } from "./layout.strings";
import DriveFileMenu from "../components/DriveFileMenu";
import { useUnsavedEditsGuard } from "../hooks/useUnsavedEditsGuard";
import { useThemeSync } from "../hooks/useThemeSync";
import '../../shared/table/styles/table.css';

export default function MainLayout() {
    const t = strings.useT();
    const [isDrawerOpen, setDrawerOpen] = useState<boolean>(false);
    const { isLight } = useThemeSync();
    // Closing or reloading the tab with unsaved edits asks first.
    useUnsavedEditsGuard();
    // Who error messages say to send a screenshot to (the server's ADMIN_NAME).
    useEffect(() => { void loadAdminName(); }, []);
    const { pathname } = useLocation();
    // The steps before an unexpected error, for its "Details" (memory only, shared/util/debug/trail.ts).
    useEffect(() => {
        setDebugVersion("website", typeof __APP_VERSION__ === "string" ? __APP_VERSION__ : "");
        return startTrail();
    }, []);
    useEffect(() => { recordPage(`#${pathname}`); }, [pathname]);

    // Every page has the sidebar (the old in-Onshape "/onshape" page didn't).
    const isSidebar = true;

    const layoutBg = isLight 
        ? "bg-zinc-50 text-zinc-900" 
        : "bg-gray-950 text-gray-100";

    return (
        <div className={`min-h-screen flex flex-col font-sans transition-colors duration-200 ${layoutBg}`}>
            <Appbar onOpenDrawer={() => setDrawerOpen(true)} isSidebar={isSidebar} />
            {isSidebar && (
                <Sidebar isOpen={isDrawerOpen} onClose={() => setDrawerOpen(false)} />
            )}
            {/* A column: the page (flex-1) fills what the bar leaves, so a short page never scrolls. */}
            <main className="flex-1 flex flex-col p-0 sm:p-6 w-full min-w-0">
                {/* Pages load on first visit (App.tsx): the bar and sidebar stay meanwhile. */}
                {/* A page that fails while drawn shows a message, not a blank page; a new page starts fresh. */}
                <ErrorBoundary key={pathname}>
                    <Suspense fallback={<PageCodeLoading text={t("loading")} />}>
                        <Outlet />
                    </Suspense>
                </ErrorBoundary>
            </main>
            <Toasts />
            {/* The team's shared Google account: who's using it (web/auth/sharedAccount.ts). */}
            <SharedNamePrompt />
            {/* Right-click on a saved image or file: "Open … in Google Drive". */}
            <DriveFileMenu />
        </div>
    );
}

/** While a page's code arrives; the loading screen (SiteIntro) waits for it too. */
function PageCodeLoading({ text }: { text: string }) {
    usePageCodeLoading();
    return <div className="p-8 text-center text-sm opacity-60">{text}</div>;
}
