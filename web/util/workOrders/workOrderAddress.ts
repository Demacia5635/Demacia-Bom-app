/**
 * Work-order serial numbers on the website (#50): people name a work order by
 * its number ("work order 1042"), from 1000 up, given by the server. Its
 * address is #/workOrder/<number>; an old address with the work order's id
 * still works and moves to the number once the work order has one
 * (WorkOrderAddress.tsx). The number replaces the typed name: a work order
 * is "Work order 1042" everywhere (workOrderTitle). Work orders made before
 * the admin numbered them have none yet: they keep the id address and show
 * their old name until then.
 */
import { fillIn } from "../../../shared/i18n/language";
import { strings } from "./workOrderAddress.strings";

/** A serial in an address: digits only, 1-9 of them (as the server's GET /db/workOrder/serial/:serial). */
export const SERIAL_IN_ADDRESS = /^\d{1,9}$/;

/** The work order's number, or undefined when it has none (yet). */
export function serialOf(wo: { serialNumber?: unknown } | null | undefined): number | undefined {
  const n = wo?.serialNumber;
  return typeof n === "number" && Number.isSafeInteger(n) && n > 0 ? n : undefined;
}

/** "#1042", or "" without a number. */
export function serialText(wo: { serialNumber?: unknown } | null | undefined): string {
  const n = serialOf(wo);
  return n === undefined ? "" : `#${n}`;
}

/**
 * What a work order is called: "Work order 1042"; before it has a number, its
 * old name. `english`: for exported files (the PDF stays English).
 */
export function workOrderTitle(wo: { serialNumber?: unknown; name?: string | null } | null | undefined, english = false): string {
  const n = serialOf(wo);
  const t = english ? (key: keyof typeof strings.en, vars?: Record<string, string>) => fillIn(strings.en[key], vars) : strings.t;
  if (n !== undefined) return t("numbered", { n: String(n) });
  return wo?.name?.trim() || t("notNumbered");
}

/** The work order's address: by number when it has one, else by id. */
export function workOrderPath(wo: { id: string; serialNumber?: unknown }): string {
  const n = serialOf(wo);
  return `/workOrder/${n === undefined ? encodeURIComponent(wo.id) : n}`;
}

// Numbers seen on this page load, so going to a number we already know needs no lookup.
const idBySerial = new Map<number, string>();

export function rememberSerial(wo: { id?: string; serialNumber?: unknown } | null | undefined): void {
  const n = serialOf(wo);
  if (n !== undefined && wo?.id) idBySerial.set(n, wo.id);
}

export function knownIdForSerial(serial: number): string | undefined {
  return idBySerial.get(serial);
}
