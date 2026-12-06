import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "../styles/panel.css";
// Shared Table styles, dark then light (the web app loads them from MainLayout).
import "../../../shared/table/styles/table.css";
// The panel's own light styles (theme.ts).
import "../styles/panelLight.css";
import { applyTheme, readThemePreference } from "./theme";
import { applyLanguage } from "../i18n/language";
import PanelApp from "./PanelApp";
import { installRequestTracking } from "../../../shared/util/api/slowRequests";
import SlowRequestNotice from "../../../shared/components/SlowRequestNotice";
import { reportPanelOpen } from "../../common/onshapeTab";
import { installPanelServerStatus } from "../server/panelServerStatus";

// Before the first render, so a light panel doesn't flash dark.
applyTheme(readThemePreference());
// The language too (ENG / עבר): Hebrew is right to left from the first paint.
applyLanguage();

// Show what the user is waiting for when a request takes more than 3 s.
installRequestTracking();

// The "server is being updated / waking up" banner hears the server calls.
installPanelServerStatus();

// Lets a second click on the icon / "BOM" button close this panel (Chrome).
reportPanelOpen();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PanelApp />
    <SlowRequestNotice />
  </StrictMode>
);
