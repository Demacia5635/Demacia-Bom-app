/**
 * Side panel root: checks the browser is signed in to Onshape, then shows the
 * BOM of the assembly in the tab this panel was opened for (one panel per tab;
 * see background.ts). There are no Demacia accounts; every
 * Onshape call uses the browser's Onshape session.
 */
import { useEffect, useState, type ReactNode } from "react";
import { readTabKind, TAB_KIND_MESSAGES, type TabKind } from "./tabType";
import AssemblyBomPage from "../bom/AssemblyBomPage";
import OnshapeLocationProvider from "../onshape/OnshapeLocationProvider";
import { setOnshapeServer } from "../onshape/onshapeDirect";
import { useOwnOnshapeTab, type OnshapeLocation } from "../../extension/onshapeTab";
import OnshapeSignInCheck from "../signIn/OnshapeSignInCheck";
import GoogleSignInGate from "../signIn/GoogleSignInGate";
import TelemetryConsentPrompt from "../telemetry/TelemetryConsentPrompt";
import PanelServerBanner from "../server/PanelServerBanner";
import PanelUpdateBar from "./PanelUpdateBar";
import { Toasts } from "../toasts/toast";
import { setOnshapeImageCache, setOnshapeImageListener } from "../../util/ApiService";
import { recordOnshapeCall } from "../telemetry/telemetry";
import { getCachedImage, putCachedImage } from "../onshape/imageCache";
import { PanelThemeContext, usePanelTheme } from "./theme";

// Table images load straight from Onshape; count them for the footprint page (/tele).
setOnshapeImageListener((url, ok) => recordOnshapeCall("GET", url, ok));
// ...and are kept until their model changes, so reopening doesn't render them again.
setOnshapeImageCache({ get: getCachedImage, put: putCachedImage });

function Message({ children }: { children: ReactNode }) {
  return (
    <div className="p-4">
      <h1 className="text-base font-bold mb-3">Demacia BOM</h1>
      <p className="text-sm text-zinc-500">{children}</p>
    </div>
  );
}

/** The BOM page for this panel's tab, or a hint when the tab isn't an assembly. */
function BomForActiveTab({ loading, location }: { loading: boolean; location: OnshapeLocation | null }) {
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

  if (loading) return <Message>Reading this tab...</Message>;
  if (!location) return <Message>Open an Onshape assembly in this tab to see its bill of materials.</Message>;
  const current = kind?.key === key ? kind.kind : null;
  if (current === null) return <Message>Reading this tab...</Message>;
  if (current === "partstudio" || current === "other") return <Message>{TAB_KIND_MESSAGES[current]}</Message>;
  // Remount per element so each assembly starts from a clean state.
  return <AssemblyBomPage key={key} />;
}

export default function PanelApp() {
  const { loading, location } = useOwnOnshapeTab();
  const theme = usePanelTheme();

  // Direct Onshape calls go to whichever Onshape server this tab is on.
  // Set during render (idempotent) rather than in an effect: child effects,
  // like the sign-in check, run before the parent's.
  if (location) setOnshapeServer(location.server);

  return (
    <PanelThemeContext.Provider value={theme}>
    <OnshapeLocationProvider location={location}>
      <main className="min-h-screen bg-zinc-950 text-zinc-100">
        <PanelUpdateBar />
        <PanelServerBanner />
        {/* The user's rule: no Google sign-in, no communication with Onshape (nothing else runs before it). */}
        <GoogleSignInGate>
          <TelemetryConsentPrompt />
          <OnshapeSignInCheck>
            <BomForActiveTab loading={loading} location={location} />
          </OnshapeSignInCheck>
        </GoogleSignInGate>
      </main>
      <Toasts />
    </OnshapeLocationProvider>
    </PanelThemeContext.Provider>
  );
}
