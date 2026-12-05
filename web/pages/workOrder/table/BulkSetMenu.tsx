import { useState } from "react";
import { BOUGHT_STATUSES, MADE_STATUSES, MANUFACTURING_METHODS, PRIORITIES } from "./workOrderOptions";

/** The columns the right-click menu can set on several rows at once, with their choices. */
const FIELDS: { key: string; label: string; options: string[] }[] = [
  // Made and bought parts have their own status lists: each row takes only its own.
  { key: "statusCode", label: "Status", options: [...MADE_STATUSES, ...BOUGHT_STATUSES.filter((s) => !MADE_STATUSES.includes(s))] },
  { key: "manufacturingMethod", label: "Method", options: MANUFACTURING_METHODS },
  { key: "Priority", label: "Priority", options: PRIORITIES },
];

interface Props {
  /** How many rows are selected. */
  count: number;
  /** Sets the column on every selected row (Table's setColumnOnSelection). */
  onSet: (key: string, value: string) => void;
}

/**
 * Part of the work order's right-click menu when several rows are selected:
 * "Set Status for N selected ▸" (and Method, Priority) opens the list in
 * place; a choice goes to every selected row whose own list has it, locked
 * cells are skipped, and the table says how many were set.
 */
export default function BulkSetMenu({ count, onSet }: Props) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <>
      {FIELDS.map((f) => (
        <div key={f.key} className="bulk-set">
          <button type="button" aria-expanded={open === f.key} onClick={() => setOpen(open === f.key ? null : f.key)}>
            Set {f.label} for {count} selected {open === f.key ? "▾" : "▸"}
          </button>
          {open === f.key && (
            <div role="group" aria-label={`${f.label} for ${count} selected`} className="bulk-set-list">
              {f.options.map((o) => (
                <button key={o} type="button" onClick={() => onSet(f.key, o)}>
                  {o}
                </button>
              ))}
            </div>
          )}
        </div>
      ))}
    </>
  );
}
