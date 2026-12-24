/**
 * One part of the Part Studio as a card (the approved mockup, 2026-12-06):
 * picture, name, catalog number, status, the table's editable fields, mass
 * and size from Onshape (read-only), file ticks, problems in red, what
 * changed since it was published, and Publish to BOM.
 */
import { useEffect, useId, useRef, useState, type KeyboardEvent, type MouseEvent } from "react";
import { AuthenticatedImage } from "../../../shared/components/AuthenticatedImage";
import type { UsedInBom } from "../bom/api/bomApi";
import type AssemblyBomRow from "../bom/models/assemblyBomRow";
import { canPickPartType, isLockedRow, isStandardRow } from "../bom/rows/rowRules";
import { PART_TYPES, partTypeLabel, partTypeOf } from "../bom/rows/partType";
import { rowDesignerText } from "../bom/rows/designer";

/** Set to Purchased on load for its vendor (vendorPurchased.ts), not published yet. */
const vendorMarked = (row: AssemblyBomRow): boolean =>
  !!row.partTypeFromVendor && partTypeOf(row) === "purchased" && !!row.modified?.includes("partType");
import { cardChanges, cardStatus, fieldTitle, formatMass, isCutOff, revisionNote, type CardFacts, type CardStatus } from "./partCards";
import { useLanguage } from "../i18n/language";
import { counted } from "../i18n/texts";
import { tPs as t } from "../i18n/texts/partStudio";
import { tNumNum } from "../i18n/texts/numNum";
import { tRows } from "../i18n/texts/rows";

const STATUS_KEY = { new: "statusNew", changed: "statusChanged", current: "statusCurrent" } as const satisfies Record<CardStatus, string>;

/** The text fields a card edits (as the table's columns). */
export type CardField = "name" | "catalogNumber" | "material" | "engineer";

export interface PartCardProps {
  row: AssemblyBomRow;
  facts: CardFacts;
  /** Problems by field (the table's work-order checks). */
  problems: Map<string, string> | undefined;
  /** AutoCATNUM (DEMO)'s number for a catalog-number problem (numberSuggestions.ts), shown in the red box. */
  suggestion?: string;
  onUseSuggestion?: () => void;
  /** Under the number: it can't be edited on this tab, or its write to Onshape failed (onshapeNumbers.ts). */
  numberNote?: string;
  /** Not a workspace: numbers go to Onshape right away, so they can't be edited here. */
  numberLocked?: boolean;
  /** Why Publish can't run now (shown on the button), else null. */
  blocked: string | null;
  /** A helper part, marked out with an X (no problems, no Publish). */
  suppressed?: boolean;
  /** Edits and Publish are off (loading, publishing, server down). */
  busy: boolean;
  /** "Publishing…" step while this card publishes. */
  publishing: string | null;
  usedIn: UsedInBom[] | null;
  defaultEngineer: string;
  materials: string[];
  engineers: string[];
  onEdit: (field: keyof AssemblyBomRow, value: string | boolean) => void;
  onPublish: () => void;
  onMenu: (x: number, y: number) => void;
}

export default function PartCard({ row, facts, problems, suggestion, onUseSuggestion, numberNote, numberLocked = false, blocked, suppressed = false, busy, publishing, usedIn, defaultEngineer, materials, engineers, onEdit, onPublish, onMenu }: PartCardProps) {
  useLanguage(); // redraws on ENG / עבר
  const status = cardStatus(row, facts);
  const changes = cardChanges(row, facts);
  const edited = new Set(row.modified ?? []);
  const locked = isLockedRow(row) || busy;
  const standard = isStandardRow(row);
  const revision = revisionNote(row, facts);
  const [open, setOpen] = useState(false);
  const allProblems = [...(problems ?? new Map<string, string>())];
  const field = (key: CardField, label: string, opts: { list?: string[]; wide?: boolean; placeholder?: string } = {}) => (
    <EditableField
      label={label}
      value={String(row[key] ?? "")}
      wide={opts.wide}
      list={opts.list}
      placeholder={opts.placeholder}
      locked={locked}
      edited={edited.has(key)}
      problem={problems?.get(key)}
      onChange={(v) => onEdit(key, v)}
    />
  );
  const openMenu = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    onMenu(e.clientX, e.clientY);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "ContextMenu" || (e.shiftKey && e.key === "F10")) {
      e.preventDefault();
      const r = e.currentTarget.getBoundingClientRect();
      onMenu(r.left + 24, r.top + 24);
    }
  };

  return (
    <article
      className={`ps-card ps-card-${status}${allProblems.length ? " ps-card-problem" : ""}${standard ? " ps-card-standard" : ""}${suppressed ? " ps-card-suppressed" : ""}`}
      tabIndex={0}
      data-row-id={row.id}
      aria-label={`${row.name} ${row.catalogNumber}`.trim()}
      onContextMenu={openMenu}
      onKeyDown={onKeyDown}
    >
      {suppressed && (
        // A large X over the whole card, corner to corner; clicks go through it (⋯ → Unsuppress).
        <svg className="ps-card-x" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <line x1="0" y1="0" x2="100" y2="100" vectorEffect="non-scaling-stroke" />
          <line x1="100" y1="0" x2="0" y2="100" vectorEffect="non-scaling-stroke" />
        </svg>
      )}
      <div className="ps-card-top">
        <div className="ps-thumb-box">
          <AuthenticatedImage className="ps-thumb" src={row.avatar} alt="" />
        </div>
        <div className="ps-card-head">
          {field("name", "", {})}
          <EditableField
            label=""
            value={String(row.catalogNumber ?? "")}
            mono
            placeholder={standard ? "—" : t("noCatalogNumber")}
            locked={locked || numberLocked}
            edited={edited.has("catalogNumber")}
            problem={problems?.get("catalogNumber")}
            onChange={(v) => onEdit("catalogNumber", v)}
          />
          {numberNote && <span className="ps-number-note">{numberNote}</span>}
        </div>
        <div className="ps-badges">
          {suppressed ? (
            <span className="ps-pill ps-pill-suppressed" title={t("suppressedTitle")}>
              {t("suppressedPill")}
            </span>
          ) : (
            <span
              className={`ps-pill ps-pill-${status}`}
              title={row.source === "db" ? (row.revision && row.revision !== "—" ? t("savedRevisionTitle", { revision: row.revision }) : t("savedTitle")) : t("notInDatabase")}
            >
              {t(STATUS_KEY[status])}
            </span>
          )}
          {standard && <span className="ps-pill ps-pill-standard" title={t("standardTitle")}>{partTypeLabel(partTypeOf(row))}</span>}
        </div>
      </div>

      <div className="ps-fields">
        {/* Part type (#44): Standard / Purchased are bought (locked, no files); saved on Publish. */}
        <label className={`ps-field${edited.has("partType") ? " ps-edited" : ""}`} title={[t("partTypeTitle"), vendorMarked(row) ? tRows("vendorMarkedPurchased") : ""].filter(Boolean).join("\n")}>
          <span className="ps-label">{tRows("labelPartType")}</span>
          <select
            className="ps-select"
            value={partTypeOf(row)}
            disabled={busy || !canPickPartType(row)}
            onChange={(e) => onEdit("partType", e.target.value)}
          >
            {PART_TYPES.map((type) => (
              <option key={type} value={type}>
                {partTypeLabel(type)}
              </option>
            ))}
          </select>
        </label>
        {field("material", t("material"), { list: materials })}
        <EditableField
          label={t("engineer")}
          // A bought part shows its producer or "Standard Item" (rowDesignerText); display only.
          value={standard ? rowDesignerText(row) : String(row.engineer ?? "")}
          list={engineers}
          // Only a part not saved yet gets the default engineer on Publish (as the table).
          placeholder={row.source === "db" ? undefined : defaultEngineer || undefined}
          locked={locked}
          edited={edited.has("engineer")}
          problem={problems?.get("engineer")}
          onChange={(v) => onEdit("engineer", v)}
        />
        <ReadOnlyField
          label={t("revision")}
          value={revision.now}
          note={revision.next ? t(row.source === "db" ? "revisionOnPublishShape" : "revisionOnPublish", { next: revision.next }) : undefined}
        />
        <ReadOnlyField label={t("mass")} value={row.massUnknown ? "—" : formatMass(row.mass)} title={row.massUnknown ? t("massUnknownTitle") : t("fromOnshape")} />
        <ReadOnlyField label={t("size")} value={row.size === undefined ? "…" : row.size || "—"} title={t("fromOnshape")} />
        <div className={`ps-field ps-wide${edited.has("wantStl") || edited.has("wantParasolid") ? " ps-edited" : ""}`}>
          <span className="ps-label">{t("files")}</span>
          <span className="ps-ticks">
            <label title={standard ? t("noFilesForBought") : t("keepStl")}>
              <input type="checkbox" checked={!standard && !!row.wantStl} disabled={locked || standard} onChange={(e) => onEdit("wantStl", e.target.checked)} /> STL
            </label>
            <label title={standard ? t("noFilesForBought") : t("keepParasolid")}>
              <input type="checkbox" checked={!standard && !!row.wantParasolid} disabled={locked || standard} onChange={(e) => onEdit("wantParasolid", e.target.checked)} /> Parasolid
            </label>
          </span>
        </div>
      </div>

      {allProblems.length > 0 && (
        <ul className="ps-problems">
          {allProblems.map(([key, text]) => (
            <li key={key}>
              ⚠ {text}
              {key === "catalogNumber" && suggestion && (
                <span className="ps-suggestion" title={tNumNum("demoHint")}>
                  {" "}
                  {tNumNum("suggests", { number: suggestion })}{" "}
                  <button type="button" className="ps-suggestion-use" disabled={locked || numberLocked} onClick={onUseSuggestion}>
                    {tNumNum("useIt")}
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {!suppressed && status === "changed" && (changes.length > 0 || facts.modelChanged) && (
        <div className="ps-changes">
          <button type="button" className="ps-link" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
            {open ? "▾" : "▸"} {t("sincePublished")}{" "}
            {changes.length > 0 ? counted(t, changes.length, "changesOne", "changesMany") : t("studioChanged")}
          </button>
          {open && (
            <ul>
              {changes.map((c) => (
                <li key={c.field} title={c.note}>
                  <span className="ps-muted">{c.label}:</span>{" "}
                  <s>
                    <bdi>{c.from}</bdi>
                  </s>{" "}
                  → <b><bdi>{c.to}</bdi></b>
                </li>
              ))}
              {facts.modelChanged && !standard && <li className="ps-muted">{t("filesMadeAgain")}</li>}
            </ul>
          )}
        </div>
      )}

      <div className="ps-card-foot">
        <span className="ps-used ps-muted" title={usedIn?.map((b) => `${b.name || t("noName")} ${b.catalogNumber}`.trim()).join("\n")}>
          {usedIn === null ? "" : usedIn.length ? t("usedIn", { list: usedIn.map((b) => b.name || b.catalogNumber || t("aBom")).join(", ") }) : t("inNoBom")}
        </span>
        {publishing !== null ? (
          <span className="ps-publishing" role="status">
            <span className="ps-spinner" aria-hidden="true" />
            {publishing}…
          </span>
        ) : (
          <button
            type="button"
            className="ps-btn-primary"
            disabled={busy || !!blocked || status === "current"}
            title={blocked ?? (status === "current" ? t("alreadyCurrent") : t("publishToBomTitle"))}
            onClick={onPublish}
          >
            {t("publishToBom")}
          </button>
        )}
        <button
          type="button"
          className="ps-btn-icon"
          aria-label={t("moreFor", { name: row.name })}
          title={t("more")}
          onClick={(e) => {
            e.stopPropagation();
            const r = e.currentTarget.getBoundingClientRect();
            onMenu(r.left - 160, r.bottom + 4);
          }}
        >
          ⋯
        </button>
      </div>
    </article>
  );
}

function EditableField({
  label,
  value,
  onChange,
  locked,
  edited,
  problem,
  list,
  wide,
  mono,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  locked: boolean;
  edited?: boolean;
  problem?: string;
  list?: string[];
  wide?: boolean;
  mono?: boolean;
  placeholder?: string;
}) {
  const [editingNow, setEditing] = useState(false);
  // Locking it (a publish started) ends the edit without saving it.
  const editing = editingNow && !locked;
  const [draft, setDraft] = useState(value);
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  // Checked on hover: the card's width changes with the panel's.
  const [cut, setCut] = useState(false);
  useEffect(() => {
    if (editing) input.current?.select();
  }, [editing]);
  const commit = () => {
    setEditing(false);
    if (draft !== value) onChange(draft);
  };
  const cls = `ps-field${wide ? " ps-wide" : ""}${edited ? " ps-edited" : ""}${problem ? " ps-has-problem" : ""}${!label ? " ps-head-field" : ""}${mono ? " ps-mono" : ""}`;
  return (
    <div className={cls}>
      {label && <span className="ps-label">{label}</span>}
      {editing ? (
        <>
          <input
            ref={input}
            className="ps-input"
            value={draft}
            list={list ? listId : undefined}
            aria-label={label || (mono ? t("catalogNumber") : t("name"))}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") commit();
              if (e.key === "Escape") {
                setDraft(value);
                setEditing(false);
              }
            }}
          />
          {list && (
            <datalist id={listId}>
              {list.map((o) => (
                <option key={o} value={o} />
              ))}
            </datalist>
          )}
        </>
      ) : (
        <button
          type="button"
          className="ps-value"
          disabled={locked}
          title={fieldTitle(value, cut, problem ?? (locked ? undefined : t("clickToEdit")))}
          onMouseEnter={(e) => setCut(isCutOff(e.currentTarget))}
          onClick={() => {
            setDraft(value);
            setEditing(true);
          }}
        >
          {value ? <bdi>{value}</bdi> : <span className="ps-placeholder">{placeholder ?? "—"}</span>}
          {edited && <span className="ps-pen" aria-label={t("differsFromSaved")}>✎</span>}
        </button>
      )}
    </div>
  );
}

function ReadOnlyField({ label, value, note, title }: { label: string; value: string; note?: string; title?: string }) {
  const [cut, setCut] = useState(false);
  return (
    <div className="ps-field" title={fieldTitle(note ? `${value} ${note}` : value, cut, title)}>
      <span className="ps-label">{label}</span>
      <span className="ps-value ps-ro" onMouseEnter={(e) => setCut(isCutOff(e.currentTarget))}>
        <bdi>{value}</bdi>
        {note && <span className="ps-muted ps-note"> {note}</span>}
      </span>
    </div>
  );
}
