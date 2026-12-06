/**
 * The choices for a work-order line's Manufacturing method, Priority and
 * status: the website's columns, filters and bulk menu offer them, and the
 * server accepts only them (POST /db/workOrder/id/:id/part).
 *
 * These are the stored values: they never change, and code compares them. The
 * website shows them in the language picked with optionLabel
 * (workOrders.strings.ts, kept apart because the server imports this file).
 */
export const MANUFACTURING_METHODS = ['Manual', 'Milled', 'Lathed', 'CNC', 'Printed', 'Externally produced', 'Purchased'];
export const PRIORITIES = ['High', 'Medium', 'Low', 'Untracked', 'Finished'];

/** Status choices for a part the team makes. */
export const MADE_STATUSES = ['CATNUM Written', 'In Planning', 'Manufacturing approved', 'In manufacturing', 'Finished Manufacturing', 'Untracked'];
/** Status choices for a bought item (isPurchasedRow); a new work order starts them at "Untracked". */
export const BOUGHT_STATUSES = ['Untracked', 'To buy', 'Finished'];
