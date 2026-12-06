import { CircleCheck, CircleX, Clock, LoaderCircle, type LucideIcon } from "lucide-react";
import { apiUrl } from "../../../../../src/util/backendHost";
import type { ServerStatus } from "../../hooks/useServerStatus";
import { localeOf, useLanguage } from "../../../i18n/language";
import { tBomUi as t } from "../../../i18n/texts/bomComponents";

/**
 * Each state has its own word AND icon shape, so it reads without colour
 * (colour-blind users); the colour is only an extra cue.
 */
const LOOK: Record<ServerStatus["state"], { icon: LucideIcon; text: string; label: string; className: string }> = {
  checking: { icon: LoaderCircle, get text() { return t("srvChecking"); }, get label() { return t("srvCheckingLabel"); }, className: "is-checking" },
  slow: { icon: Clock, get text() { return t("srvSlow"); }, get label() { return t("srvSlowLabel"); }, className: "is-slow" },
  ok: { icon: CircleCheck, get text() { return t("srvOk"); }, get label() { return t("srvOkLabel"); }, className: "is-ok" },
  down: { icon: CircleX, get text() { return t("srvDown"); }, get label() { return t("srvDownLabel"); }, className: "is-down" },
};

/** The server's state next to the title: icon + word (e.g. "✓ Online"). Click to check again. */
export default function ServerStatusBadge({ status, onCheck }: { status: ServerStatus; onCheck: () => void }) {
  useLanguage();
  const look = LOOK[status.state];
  const Icon = look.icon;
  const checked = status.checkedAt ? t("srvChecked", { time: new Date(status.checkedAt).toLocaleTimeString(localeOf()) }) : "";
  const title = `${look.label}${status.detail ? `: ${status.detail}` : ""}${checked}\n${apiUrl("")}\n${t("srvClickAgain")}`;
  return (
    <button
      type="button"
      className={`assembly-bom-server-status ${look.className}`}
      onClick={onCheck}
      title={title}
      aria-label={t("srvAria", { label: look.label })}
    >
      <Icon size={13} strokeWidth={2.5} aria-hidden="true" className={status.state === "checking" ? "animate-spin" : undefined} />
      <span>{look.text}</span>
    </button>
  );
}
