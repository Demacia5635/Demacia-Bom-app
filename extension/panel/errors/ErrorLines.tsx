/**
 * Shows a message from panelError.ts: its words, and its technical line
 * (marked with TECH_LINE) small and muted below, for the screenshot.
 * `icon`: the warning triangle before the words, as in the red error boxes
 * (lucide's AlertTriangle, the website's too).
 */
import { AlertTriangle } from "lucide-react";
import { TECH_LINE } from "./panelError";

export default function ErrorLines({ text, icon = false }: { text: string; icon?: boolean }) {
  const lines = text.split("\n");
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
            {line}
          </span>
        )
      )}
    </>
  );
}
