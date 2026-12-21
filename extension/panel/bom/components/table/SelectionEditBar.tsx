import { useState } from "react";
import { useLanguage } from "../../../i18n/language";
import { tBomUi as t } from "../../../i18n/texts/bomComponents";
import { PART_TYPES, partTypeLabel, type PartType } from "../../rows/partType";

/** The cells the bar can set on every selected row. */
export type BulkField = "material" | "engineer" | "wantStl" | "wantParasolid" | "partType";

/**
 * At the bottom of the panel while the selection covers several rows: sets Material,
 * Designer, the STL / Parasolid ticks or the Part type on all of them at once.
 * Bought (locked) rows are skipped, except for the Part type; material and
 * files apply to parts only.
 */
export default function SelectionEditBar({
  rowCount,
  editableCount,
  partTypeCount,
  disabled,
  onSet,
}: {
  rowCount: number;
  /** Selected rows that aren't locked (bought / vendor / Standard Content). */
  editableCount: number;
  /** Selected rows whose Part type can be picked (canPickPartType: bought ones too). */
  partTypeCount: number;
  /** While loading or publishing. */
  disabled: boolean;
  onSet: (field: BulkField, value: string | boolean) => void;
}) {
  useLanguage();
  const [material, setMaterial] = useState("");
  const [engineer, setEngineer] = useState("");
  const [partType, setPartType] = useState<PartType>("purchased");
  const off = disabled || editableCount === 0;
  const textField = (label: string, field: "material" | "engineer", value: string, set: (v: string) => void) => (
    <label className="bom-toolbar-toggle">
      {label}
      <input
        type="text"
        value={value}
        onChange={(e) => set(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !off) onSet(field, value);
        }}
        disabled={off}
        className="w-28 rounded border border-zinc-700 bg-transparent px-1.5 py-0.5"
        placeholder={label}
      />
      <button type="button" className="bom-toolbar-btn" disabled={off} onClick={() => onSet(field, value)} title={t("selSetTitle", { label })}>
        {t("selSet")}
      </button>
    </label>
  );
  const tickField = (label: string, field: "wantStl" | "wantParasolid") => (
    <span className="bom-toolbar-toggle">
      {label}
      <button type="button" className="bom-toolbar-btn" disabled={off} onClick={() => onSet(field, true)} title={t("selTickTitle", { label })}>
        ✓
      </button>
      <button type="button" className="bom-toolbar-btn" disabled={off} onClick={() => onSet(field, false)} title={t("selUntickTitle", { label })}>
        ✗
      </button>
    </span>
  );
  return (
    <div
      // Floats at the bottom of the panel, so it doesn't move the table while you select.
      className="assembly-bom-selection-bar fixed bottom-6 left-2 right-2 z-30 flex flex-wrap items-center gap-2 rounded-lg border border-blue-500/60 bg-zinc-900/95 px-3 py-2 text-xs shadow-lg"
      role="toolbar"
      aria-label={t("selBar")}
      // Clicking here keeps the table's selection (useCellSelection).
      data-keep-cell-selection
    >
      <strong>
        {t("selRows", { n: rowCount })}
        {editableCount < rowCount ? t("selEditable", { n: editableCount }) : ""}
      </strong>
      {textField(t("colMaterial"), "material", material, setMaterial)}
      {textField(t("colEngineer"), "engineer", engineer, setEngineer)}
      {tickField("STL", "wantStl")}
      {tickField("Parasolid", "wantParasolid")}
      <label className="bom-toolbar-toggle">
        {t("colPartType")}
        <select
          value={partType}
          onChange={(e) => setPartType(e.target.value as PartType)}
          disabled={disabled || partTypeCount === 0}
          className="rounded border border-zinc-700 bg-transparent px-1 py-0.5"
        >
          {PART_TYPES.map((type) => (
            <option key={type} value={type}>
              {partTypeLabel(type)}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="bom-toolbar-btn"
          disabled={disabled || partTypeCount === 0}
          onClick={() => onSet("partType", partType)}
          title={t("selSetTitle", { label: t("colPartType") })}
        >
          {t("selSet")}
        </button>
      </label>
    </div>
  );
}
