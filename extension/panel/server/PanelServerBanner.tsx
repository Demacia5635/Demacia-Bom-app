/**
 * The panel's banner while the server is being updated, waking up or
 * reconnecting to its database (extension/panelServerStatus.ts). Same titles
 * as the website's "being updated" screen (components/ServerUpdatingScreen).
 * Publish BOM is locked meanwhile; the banner goes when the server is back.
 */
import { useEffect, useState } from "react";
import { usePanelServerDown, type PanelServerDown } from "./panelServerStatus";
import { adminName } from "../../../shared/util/api/friendlyError";

const TITLES: Record<PanelServerDown, string> = {
  updating: "The server is being updated",
  waking: "Waking up the server",
  database: "The database is reconnecting",
};

const TAKING_LONG_MS = 2 * 60_000;

export default function PanelServerBanner() {
  const { down, since } = usePanelServerDown();
  const [now, setNow] = useState(() => Date.now());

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
        {TITLES[down]}
        {down === "waking" ? " (about 30–60 seconds)" : ""}
      </p>
      <p className="panel-server-banner-warning">
        Please don&apos;t make changes or publish until it&apos;s back; they may not be saved.
      </p>
      <p className="panel-server-banner-muted">Checking again every few seconds… Publish BOM is off until then.</p>
      {takingLong && (
        <p className="panel-server-banner-muted">Taking longer than usual. If it doesn&apos;t come back in a few minutes, tell {adminName()}.</p>
      )}
    </div>
  );
}
