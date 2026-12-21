/**
 * How a work order is named in events and the audit log (#50, the user's
 * decision): its serial number ("work order 1042"); a work order without one
 * yet (before the admin numbers the older ones) by its name, then its id.
 */
export function workOrderLabel(order: { serialNumber?: unknown; name?: unknown; id?: unknown } | null | undefined, id?: string): string {
    if (Number.isInteger(order?.serialNumber)) return String(order!.serialNumber);
    if (typeof order?.name === "string" && order.name.trim()) return order.name;
    return id ?? (typeof order?.id === "string" ? order.id : "");
}
