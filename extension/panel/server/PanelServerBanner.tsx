/**
 * The panel's banner while the server is being updated, waking up or
 * reconnecting to its database (extension/panelServerStatus.ts). Same titles
 * as the website's "being updated" screen (components/ServerUpdatingScreen).
 * Publish BOM is locked meanwhile; the banner goes when the server is back.
 */
import { useEffect, useState } from "react";
import { usePanelServerDown, type PanelServerDown } from "./panelServerStatus";
import { adminName } from "../../../shared/util/api/friendlyError";
import { useLanguage } from "../i18n/language";
import { tApp } from "../i18n/texts/app";

const TITLES = {
  updating: "serverUpdating",
  waking: "serverWaking",
  database: "serverDatabase",
} as const satisfies Record<PanelServerDown, string>;

const TAKING_LONG_MS = 2 * 60_000;

export default function PanelServerBanner() {
  const { down, since } = usePanelServerDown();
  const [now, setNow] = useState(() => Date.now());
  useLanguage();

  useEffect(() => {
    if (!down) return;
    const timer = window.setInterval(() => setNow(Date.now()), 5000);
    return () => window.clearInterval(timer);
  }, [down]);

  if (!down) return null;
  const takingLong = now - since > TAKING_LONG_MS;

  return (
    <div role="alert" aria-live="polite" className="panel-server-banner">
      <p className="panel-server-banner-title">
        <span className="panel-server-banner-dot" aria-hidden="true" />
        {tApp(TITLES[down])}
        {down === "waking" ? tApp("serverWakingTime") : ""}
      </p>
      <p className="panel-server-banner-warning">{tApp("serverDontChange")}</p>
      <p className="panel-server-banner-muted">{tApp("serverChecking")}</p>
      {takingLong && (
        <p className="panel-server-banner-muted">{tApp("serverTakingLong", { admin: adminName() })}</p>
      )}
    </div>
  );
}
