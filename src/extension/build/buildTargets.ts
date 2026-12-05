/**
 * What an extension build may point at (Sec's L11). The 6.0.0 shell is
 * frozen: whatever server and panel it's built with, every user keeps
 * forever. So every build refuses anything but production, except the
 * explicit `--mode panel-dev` (a local panel and server, never released).
 * vite.extension.config.ts runs this before building; release.mjs builds
 * through it.
 */
export const PRODUCTION_BACKEND_ORIGIN = "https://demacia-bom-app-n2ag.onrender.com";
export const PRODUCTION_WEBSITE_URL = "https://demacia5635.github.io/Demacia-Bom-app/";
export const PRODUCTION_PANEL_URL = `${PRODUCTION_WEBSITE_URL}panel/`;
export const DEV_MODE = "panel-dev";

/** Why this build can't be made (null: it can). */
export function buildTargetProblem(mode: string, backendUrl: string, panelUrl: string): string | null {
  if (mode === DEV_MODE) return null;
  let backendOrigin: string;
  try {
    backendOrigin = new URL(backendUrl).origin;
  } catch {
    return `VITE_CLIENT_URL isn't a URL: "${backendUrl}"`;
  }
  if (backendOrigin !== PRODUCTION_BACKEND_ORIGIN) {
    return (
      `VITE_CLIENT_URL is ${backendOrigin}, not the production server ${PRODUCTION_BACKEND_ORIGIN}. ` +
      `An extension build bakes the server in for good: fix .env.local, or build with --mode ${DEV_MODE} for local testing (never released).`
    );
  }
  if (panelUrl !== PRODUCTION_PANEL_URL) return `The panel URL is ${panelUrl}, not ${PRODUCTION_PANEL_URL}.`;
  return null;
}
