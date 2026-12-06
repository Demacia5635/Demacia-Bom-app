/**
 * Shows a message from panelError.ts: its words, and its technical line
 * (marked with TECH_LINE) small and muted below, for the screenshot.
 */
import { TECH_LINE } from "./panelError";

export default function ErrorLines({ text }: { text: string }) {
  const lines = text.split("\n");
  return (
    <>
      {lines.map((line, i) =>
        line.startsWith(TECH_LINE) ? (
          <span key={i} className="panel-error-tech">
            {line.slice(TECH_LINE.length)}
          </span>
        ) : (
          <span key={i} className="panel-error-words">
            {line}
          </span>
        )
      )}
    </>
  );
}
