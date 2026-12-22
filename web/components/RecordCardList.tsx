import type { ReactNode } from "react";
import { AuthenticatedImage } from "../../shared/components/AuthenticatedImage";
import { useThemeClasses } from "../hooks/useThemeClasses";
import { strings } from "./components.strings";

interface RecordCardItem {
  id: string;
  image: string;
  name: string;
  catalogNumber?: string;
  /** Shown as "Rev 3" after the catalog number; nothing for "—" (standard parts) or "". */
  revision?: string;
  quantity?: number;
  /** A small note after the name ("Sub-assembly", "Bought"). */
  tag?: string;
  /** One more line under the catalog number, e.g. "Designer: Dana". */
  detail?: string;
}

/**
 * The phone layout of the BOM / work-order parts (usePhoneCards): one card per
 * part with its image, name, catalog number and quantity. Tapping a card calls
 * `onOpen` (Part Portal); `extra` adds controls under it (they don't open it).
 */
export default function RecordCardList<Row>({ rows, item, onOpen, extra, empty }: {
  rows: Row[];
  item: (row: Row) => RecordCardItem;
  onOpen: (row: Row) => void;
  extra?: (row: Row) => ReactNode;
  /** Shown with no rows (default "No parts to show."). */
  empty?: string;
}) {
  const t = strings.useT();
  const theme = useThemeClasses();
  if (rows.length === 0) return <p className={`py-6 text-center text-sm ${theme.textMuted}`}>{empty ?? t("noPartsToShow")}</p>;
  return (
    <ul className="space-y-2" aria-label={t("parts")}>
      {rows.map((row, index) => {
        const it = item(row);
        const more = extra?.(row);
        return (
          <li key={`${it.id}-${index}`} data-row-id={it.id} className={`border rounded-xl ${theme.cardWithText}`}>
            <button type="button" onClick={() => onOpen(row)} className="w-full flex items-center gap-3 p-3 text-start">
              <span className={`w-14 h-14 shrink-0 rounded-lg overflow-hidden border flex items-center justify-center text-[10px] ${theme.imageBox}`}>
                {it.image ? <AuthenticatedImage src={it.image} alt="" className="w-full h-full object-cover" /> : <span className={theme.textMuted}>{t("noImage")}</span>}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold break-words leading-snug">{it.name || t("noName")}</span>
                <span className={`block text-xs ${theme.textMuted}`}>
                  {/* "5635-25-100 · Rev 3 · Bought" */}
                  {[
                    it.catalogNumber && <bdi key="cat" dir="ltr" className="font-mono">{it.catalogNumber}</bdi>,
                    it.revision && it.revision !== "—" && <span key="rev">{t("rev", { revision: it.revision })}</span>,
                    it.tag && <span key="tag">{it.tag}</span>,
                  ]
                    .filter(Boolean)
                    .flatMap((part, i) => (i > 0 ? [" · ", part] : [part]))}
                </span>
                {it.detail && <span className={`block text-xs ${theme.textMuted}`}>{it.detail}</span>}
              </span>
              {it.quantity != null && (
                <span className="shrink-0 text-end">
                  <span className="block text-lg font-bold tabular-nums leading-none">×{it.quantity}</span>
                  <span className={`block text-[10px] uppercase ${theme.textMuted}`}>{t("qty")}</span>
                </span>
              )}
            </button>
            {more && <div className="px-3 pb-3 -mt-1">{more}</div>}
          </li>
        );
      })}
    </ul>
  );
}

/** "Table view" / "Card view" switch shown on phones above the parts. */
export function CardViewToggle({ tableView, onChange }: { tableView: boolean; onChange: (tableView: boolean) => void }) {
  const t = strings.useT();
  const theme = useThemeClasses();
  return (
    <button
      type="button"
      onClick={() => onChange(!tableView)}
      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${theme.border} ${theme.textValue} hover:bg-zinc-500/10`}
    >
      {tableView ? t("cardView") : t("tableView")}
    </button>
  );
}
