/**
 * Shows a message from panelError.ts: its words, and its technical line
 * (marked with TECH_LINE) small and muted below, for the screenshot.
 * `icon`: the warning triangle before the words, as in the red error boxes
 * (lucide's AlertTriangle, the website's too).
 * The words go through the shared ErrorMessage (Web's): "Something went
 * wrong…" gets the link to the issues folder when the server names one, and
 * catalog numbers stay on one line.
 */
import { AlertTriangle } from "lucide-react";
import ErrorMessage from "../../../shared/components/ErrorMessage";
import { TECH_LINE } from "./panelError";

export default function ErrorLines({ text, icon = false, onDetailsOpen }: {
  text: string;
  icon?: boolean;
  /** The error's Details were opened (a toast then stays up). */
  onDetailsOpen?: () => void;
}) {
  const lines = text.split("\n");
  // The technical line, also for the Details under "Something went wrong…".
  const technical = lines.filter((l) => l.startsWith(TECH_LINE)).map((l) => l.slice(TECH_LINE.length)).join(" · ");
  return (
    <>
      {lines.map((line, i) =>
        line.startsWith(TECH_LINE) ? (
          // The technical line stays English and left to right, in Hebrew too.
          <bdi key={i} dir="ltr" className="panel-error-tech">
            {line.slice(TECH_LINE.length)}
          </bdi>
        ) : (
          <span key={i} className="panel-error-words">
            {icon && i === 0 && <AlertTriangle className="panel-error-icon" aria-hidden="true" />}
            <ErrorMessage text={line} detail={technical || undefined} onDetailsOpen={onDetailsOpen} />
          </span>
        )
      )}
    </>
  );
}
