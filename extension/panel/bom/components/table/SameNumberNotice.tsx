import { itemsText, quotedList, type SameNumberGroup } from "../../rows/sameParts";
import { useLanguage } from "../../../i18n/language";
import { tBomUi as t } from "../../../i18n/texts/bomComponents";

/**
 * Above the BOM table: catalog numbers used by several items (sameParts.ts).
 * Same name = the same part: "Combine" makes it one row. Different names = a
 * mistake to fix in Onshape (also a problem on the rows); "Combine anyway"
 * if they really are one part. Nothing is combined without a click here or
 * in the Publish dialog.
 */
export default function SameNumberNotice({
  groups,
  onCombine,
}: {
  groups: SameNumberGroup[];
  onCombine: (keys: string[]) => void;
}) {
  useLanguage();
  if (groups.length === 0) return null;
  const copies = groups.filter((g) => g.kind === "copies");
  return (
    <div className="same-number-notice mb-2" role="status">
      <div className="same-number-notice-title">
        {groups.length === 1 ? t("sameTitleOne") : t("sameTitleMany", { n: groups.length })}
      </div>
      <ul>
        {groups.map((g) => {
          const names = [...new Set(g.items.map((i) => String(i.name ?? "").trim()))];
          return (
            <li key={g.key} className={g.kind === "conflict" ? "same-number-conflict" : undefined}>
              <span>
                <strong>
                  <bdi>{g.catalogNumber}</bdi>
                </strong>
                {g.kind === "copies" ? (
                  t("sameCopies", { count: g.items.length, names: quotedList(names) })
                ) : g.combinable ? (
                  t("sameConflict", { items: itemsText(g.items) })
                ) : (
                  t("sameWithAssembly", { items: itemsText(g.items) })
                )}
              </span>
              {g.combinable && (
                <button
                  type="button"
                  className="bom-toolbar-btn"
                  title={g.kind === "copies"
                    ? t("sameCombineTitle")
                    : t("sameCombineAnywayTitle")}
                  onClick={() => onCombine([g.key])}
                >
                  {g.kind === "copies" ? t("sameCombine") : t("sameCombineAnyway")}
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {copies.length > 1 && (
        <button type="button" className="bom-toolbar-btn" onClick={() => onCombine(copies.map((g) => g.key))}>
          {t("sameCombineAll", { n: copies.length })}
        </button>
      )}
    </div>
  );
}
