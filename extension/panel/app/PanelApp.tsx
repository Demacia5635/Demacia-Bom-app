/**
 * Side panel root: checks the browser is signed in to Onshape, then shows the
 * BOM of the assembly (or the parts of the Part Studio) in the tab this panel was opened for (one panel per tab;
 * see background.ts). There are no Demacia accounts; every
 * Onshape call uses the browser's Onshape session.
 */
import { useEffect, useState, type ReactNode } from "react";
import { readTabKind, TAB_KIND_MESSAGES, type TabKind } from "./tabType";
import BomPage from "../bom/BomPage";
import PartStudioPage from "../partStudio/PartStudioPage";
import OnshapeLocationProvider from "../onshape/OnshapeLocationProvider";
import { setOnshapeServer } from "../onshape/onshapeDirect";
import { useOwnOnshapeTab, type OnshapeLocation } from "../../common/onshapeTab";
import OnshapeSignInCheck from "../signIn/OnshapeSignInCheck";
import GoogleSignInGate from "../signIn/GoogleSignInGate";
import TelemetryConsentPrompt from "../telemetry/TelemetryConsentPrompt";
import PanelServerBanner from "../server/PanelServerBanner";
import PanelUpdateBar from "./PanelUpdateBar";
import { Toasts } from "../toasts/toast";
import { setOnshapeImageCache, setOnshapeImageListener } from "../../../shared/util/api/ApiService";
import { recordOnshapeCall } from "../telemetry/telemetry";
import { getCachedImage, putCachedImage } from "../onshape/imageCache";
import { PanelThemeContext, usePanelTheme } from "./theme";
import PanelErrorBoundary from "../errors/PanelErrorBoundary";
import { loadAdminName } from "../../../shared/util/api/friendlyError";
import LanguageSwitch from "../i18n/LanguageSwitch";
import { useLanguage } from "../i18n/language";
import { tApp } from "../i18n/texts/app";
import { recordPage, setDebugVersion, startTrail } from "../../../shared/util/debug/trail";
import { setCopyText } from "../../../shared/util/misc/copyText";
import { bridgeRequest, isHostedPanel, shellWelcome } from "../../common/bridge/client";
import { extensionVersion, PANEL_RELEASE, PANEL_VERSION } from "./panelUpdate";

// Table images load straight from Onshape; count them for the footprint page (/tele).
setOnshapeImageListener((url, ok) => recordOnshapeCall("GET", url, ok));
// ...and are kept until their model changes, so reopening doesn't render them again.
setOnshapeImageCache({ get: getCachedImage, put: putCachedImage });
// The steps before an unexpected error, for its Details (Web's shared/util/debug/trail.ts; kept in memory only).
startTrail();
setDebugVersion("panel", PANEL_RELEASE || PANEL_VERSION);
// "Copy details" in the hosted panel (a frame that may not have the clipboard):
// through the shell, or (Firefox's shell, 6.1.0 F, has no "copy") on the click
// itself, which the shell's iframe allows (allow="clipboard-write").
if (isHostedPanel()) {
  setCopyText(async (text) => {
    if (shellWelcome()?.features?.includes("copy") === false) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    await bridgeRequest("copy", { text });
    return true;
  });
}

function Message({ children }: { children: ReactNode }) {
  return (
    <div className="p-4">
      <h1 className="text-base font-bold mb-3">Demacia PIM</h1>
      <p className="text-sm text-zinc-500">{children}</p>
    </div>
  );
}

/** The BOM page for this panel's tab, or a hint when the tab isn't an assembly. */
function BomForActiveTab({ loading, location }: { loading: boolean; location: OnshapeLocation | null }) {
  useLanguage();
  const key = location ? `${location.documentId}/${location.wvmType}/${location.wvmId}/${location.elementId}` : "";
  // The tab's kind, for the element it's on (re-checked when the tab changes).
  const [kind, setKind] = useState<{ key: string; kind: TabKind | "unknown" } | null>(null);
  useEffect(() => {
    if (!location) return;
    let cancelled = false;
    readTabKind(location).then(
      (k) => !cancelled && setKind({ key, kind: k }),
      // Onshape couldn't say: try the BOM as before (its own error explains).
      () => !cancelled && setKind({ key, kind: "unknown" })
    );
    return () => {
      cancelled = true;
    };
  }, [key, location]);

  const current = kind?.key === key ? kind.kind : null;
  // The view, for an error's Details: its kind only (never the document).
  const view = loading ? "reading" : !location ? "no-document" : (current ?? "reading");
  useEffect(() => {
    recordPage(`#/panel/${view}`);
  }, [view, key]);

  if (loading) return <Message>{tApp("readingTab")}</Message>;
  if (!location) return <Message>{tApp("openAssembly")}</Message>;
  if (current === null) return <Message>{tApp("readingTab")}</Message>;
  if (current === "other") return <Message>{TAB_KIND_MESSAGES[current]}</Message>;
  // A Part Studio: its parts as cards, each published on its own.
  if (current === "partstudio") return <PartStudioPage key={key} />;
  // Remount per element so each assembly starts from a clean state.
  return <BomPage key={key} />;
}

export default function PanelApp() {
  const { loading, location } = useOwnOnshapeTab();
  const theme = usePanelTheme();

  // Direct Onshape calls go to whichever Onshape server this tab is on.
  // Set during render (idempotent) rather than in an effect: child effects,
  // like the sign-in check, run before the parent's.
  if (location) setOnshapeServer(location.server);

  // Who error messages name ("…send it to <admin>"): once, kept for when the server is down.
  useEffect(() => {
    void loadAdminName();
    // The shell's version is known once it has said hello.
    setDebugVersion("extension", extensionVersion());
  }, []);

  return (
    <PanelThemeContext.Provider value={theme}>
    <OnshapeLocationProvider location={location}>
      <main className="min-h-screen bg-zinc-950 text-zinc-100">
        <div className="panel-lang-row">
          <LanguageSwitch />
        </div>
        <PanelUpdateBar />
        <PanelServerBanner />
        {/* The user's rule: no Google sign-in, no communication with Onshape (nothing else runs before it). */}
        <PanelErrorBoundary>
          <GoogleSignInGate>
            <TelemetryConsentPrompt />
            <OnshapeSignInCheck>
              <BomForActiveTab loading={loading} location={location} />
            </OnshapeSignInCheck>
          </GoogleSignInGate>
        </PanelErrorBoundary>
      </main>
      <Toasts />
    </OnshapeLocationProvider>
    </PanelThemeContext.Provider>
  );
}
