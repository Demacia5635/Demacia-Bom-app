import { CircleCheck, CircleX, Clock, LoaderCircle, type LucideIcon } from "lucide-react";
import { apiUrl } from "../../../../../src/util/backendHost";
import type { ServerStatus } from "../../hooks/useServerStatus";

/**
 * Each state has its own word AND icon shape, so it reads without colour
 * (colour-blind users); the colour is only an extra cue.
 */
const LOOK: Record<ServerStatus["state"], { icon: LucideIcon; text: string; label: string; className: string }> = {
  checking: { icon: LoaderCircle, text: "Checking…", label: "Checking the server...", className: "is-checking" },
  slow: { icon: Clock, text: "Waking up", label: "The server is slow to answer (probably waking up; up to a minute)", className: "is-slow" },
  ok: { icon: CircleCheck, text: "Online", label: "Server and database online", className: "is-ok" },
  down: { icon: CircleX, text: "Offline", label: "Server not reachable", className: "is-down" },
};

/** The server's state next to the title: icon + word (e.g. "✓ Online"). Click to check again. */
export default function ServerStatusBadge({ status, onCheck }: { status: ServerStatus; onCheck: () => void }) {
  const look = LOOK[status.state];
  const Icon = look.icon;
  const checked = status.checkedAt ? ` · checked ${new Date(status.checkedAt).toLocaleTimeString()}` : "";
  const title = `${look.label}${status.detail ? `: ${status.detail}` : ""}${checked}\n${apiUrl("")}\nClick to check again.`;
  return (
    <button
      type="button"
      className={`assembly-bom-server-status ${look.className}`}
      onClick={onCheck}
      title={title}
      aria-label={`Server: ${look.label}. Click to check again.`}
    >
      <Icon size={13} strokeWidth={2.5} aria-hidden="true" className={status.state === "checking" ? "animate-spin" : undefined} />
      <span>{look.text}</span>
    </button>
  );
}
