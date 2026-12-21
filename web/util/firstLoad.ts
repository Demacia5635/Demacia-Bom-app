/**
 * Whether a page's code is still on its way (the pages load on first visit:
 * App.tsx), for the loading screen (layout/SiteIntro.tsx): a page whose code
 * hasn't arrived yet hasn't asked for its data either, so "nothing loading"
 * wouldn't mean it's ready. MainLayout's Suspense fallback counts itself here.
 */
import { useEffect } from "react";

let loadingPages = 0;

export const isPageCodeLoading = (): boolean => loadingPages > 0;

/** Rendered while a page's code loads (as the Suspense fallback, or inside it). */
export function usePageCodeLoading(): void {
  useEffect(() => {
    loadingPages++;
    return () => {
      loadingPages--;
    };
  }, []);
}
