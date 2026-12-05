/**
 * The hosted panel: the website's /panel/ page (Web's vite.panel.config.ts
 * builds extension/chrome/hosted/panel/index.html → this), shown inside the Chrome shell's iframe.
 * The same panel as the extension's bundled one (PanelApp), but everything
 * that needs the browser or Onshape goes through the shell (bridge/client.ts).
 *
 * First it connects to the shell. A shell too old for this panel → "Please
 * update the extension" (with the team's Drive folder); no shell answering
 * (or the page opened outside the extension) → "The extension didn't answer".
 */
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../styles/panel.css";
import "../../../shared/table/styles/table.css";
import "../styles/panelLight.css";
import { applyTheme, readThemePreference } from "./theme";
import HostedPanel from "./HostedPanel";
import { installRequestTracking } from "../../../shared/util/api/slowRequests";
import SlowRequestNotice from "../../../shared/components/SlowRequestNotice";
import { installPanelServerStatus } from "../server/panelServerStatus";

applyTheme(readThemePreference());
installRequestTracking();
installPanelServerStatus();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <HostedPanel />
    <SlowRequestNotice />
  </StrictMode>
);
