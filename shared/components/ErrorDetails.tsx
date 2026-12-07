import { useState, type SyntheticEvent } from "react";
import { getLanguage, inLanguage, useLanguage, type Language } from "../i18n/language";
import { adminName } from "../util/api/friendlyError";
import { strings } from "../util/api/api.strings";
import { debugDetails, trailSteps, type TrailStep } from "../util/debug/trail";
import { copyText } from "../util/misc/copyText";

/**
 * The "Details" toggle of an unexpected error ("Something went wrong…"): when
 * opened, what to send the admin as plain text: time, versions, language,
 * page, browser and window, the error's technical line, and the steps just
 * before it (shared/util/debug/trail.ts), with "Copy details". Nothing is sent
 * by itself. The steps are the ones up to when the error was shown.
 *
 * Inside a toast (which closes on a click) its clicks and keys stay here;
 * `onOpen` lets the toast stay up while the details are read. Made of spans,
 * so it can sit inside a <p>. Its own clicks aren't steps (data-trail="off").
 */
export default function ErrorDetails({ lang, technical, onOpen, steps, at, defaultOpen = false }: {
  /** The error sentence's language (its words follow it); defaults to the one shown. */
  lang?: Language;
  technical?: string;
  onOpen?: () => void;
  /** A fixed trail (the development preview); else the trail when this was first drawn. */
  steps?: TrailStep[];
  at?: number;
  defaultOpen?: boolean;
}) {
  const shown = useLanguage();
  const words = lang ?? shown;
  const t = (key: Parameters<typeof strings.t>[0], vars?: Record<string, string>) => inLanguage(words, () => strings.t(key, vars));
  const [open, setOpen] = useState(defaultOpen);
  const [copied, setCopied] = useState<"" | "yes" | "no">("");
  // The moment of the error and the steps up to it: kept from the first drawing.
  const [snapshot] = useState(() => ({ at: at ?? Date.now(), steps: steps ?? trailSteps() }));
  const text = () => debugDetails({ ...snapshot, technical, language: getLanguage() });
  const keep = (e: SyntheticEvent) => e.stopPropagation();
  const link = "underline font-semibold hover:opacity-80";

  return (
    <span data-trail="off" onClick={keep} onKeyDown={keep} className="contents">
      {" "}
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          if (!open) onOpen?.();
          setOpen(!open);
          setCopied("");
        }}
        className={`${link} whitespace-nowrap`}
      >
        {open ? t("hideDetails") : t("details")}
      </button>
      {open && (
        <span className="block mt-2 rounded-md bg-black/30 p-2 text-start">
          <span className="block text-xs opacity-80">{inLanguage(words, () => strings.t("detailsNote", { name: adminName() }))}</span>
          <span dir="ltr" className="block mt-1.5 max-h-64 overflow-auto whitespace-pre-wrap break-words text-[11px] leading-snug font-mono select-all text-left">
            {text()}
          </span>
          <span className="flex items-center gap-3 mt-1.5 text-xs">
            <button type="button" className={link} onClick={() => void copyText(text()).then((ok) => setCopied(ok ? "yes" : "no"))}>
              {t("copyDetails")}
            </button>
            {copied && <span role="status">{copied === "yes" ? t("copied") : t("copyFailed")}</span>}
          </span>
        </span>
      )}
    </span>
  );
}
