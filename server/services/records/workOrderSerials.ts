/**
 * Work-order serial numbers (#50; security review D2): every work order gets
 * a unique `serialNumber` from 1000 up. Only the server gives them out (a
 * client's is ignored: cleanUpdateBody drops it), a number never changes and
 * is never given out twice.
 *
 * - The counter ("workOrderSerial" in `counters`) holds the last number given
 *   out; a new work order takes the next one with one atomic $inc. The unique
 *   index on WorkOrder.serialNumber backs it: a clash (a counter behind the
 *   stored numbers) moves the counter past the highest one and tries again.
 * - The existing work orders are numbered once by the admin
 *   (POST /api/admin/workorders/serials, numberExisting below), by creation
 *   date, oldest first. Until then (and while it runs) new work orders are
 *   refused (SerialsNotReady), so no new one can take a number before the
 *   older ones. A database with no unnumbered work order (a new one, or after
 *   the run) is ready by itself.
 */
import Counter from "../../models/Counter";
import WorkOrder from "../../models/WorkOrder";
import { isDuplicateKeyError } from "../../controllers/shared/upsert";

export const FIRST_SERIAL = 1000;
const KEY = "workOrderSerial";
/** Tries when a new number clashes with a stored one. */
const MAX_TRIES = 5;

/** New work orders can't be numbered yet: the admin hasn't numbered the existing ones, or is doing it now. */
export class SerialsNotReady extends Error {
    readonly code = "SERIALS_NOT_READY";
    constructor() {
        super("New work orders are paused until the admin numbers the existing ones (Admin: work-order serial numbers).");
    }
}

/** The highest stored serial number (FIRST_SERIAL - 1 when there's none). */
export async function maxSerial(): Promise<number> {
    const top = await WorkOrder.findOne({ serialNumber: { $exists: true } }, { serialNumber: 1 }).sort({ serialNumber: -1 }).lean<{ serialNumber?: number }>();
    return Number.isInteger(top?.serialNumber) ? (top!.serialNumber as number) : FIRST_SERIAL - 1;
}

/** Makes sure the counter exists, is ready and is at least the highest stored number, or throws SerialsNotReady. */
async function ensureReady(): Promise<void> {
    const counter = await Counter.findById(KEY).lean<{ state?: string }>();
    if (counter?.state === "ready") return;
    if (counter?.state === "migrating") throw new SerialsNotReady();
    if (await WorkOrder.exists({ serialNumber: { $exists: false } })) throw new SerialsNotReady();
    // Nothing to number: ready now (the upsert gives a new counter its start).
    await Counter.findOneAndUpdate({ _id: KEY }, { $max: { seq: await maxSerial() }, $set: { state: "ready" } }, { upsert: true });
}

/** The next serial number, taken atomically. Throws SerialsNotReady before the existing ones are numbered. */
export async function nextSerial(): Promise<number> {
    await ensureReady();
    const counter = await Counter.findOneAndUpdate({ _id: KEY, state: "ready" }, { $inc: { seq: 1 } }, { returnDocument: "after" }).lean<{ seq: number }>();
    if (!counter) throw new SerialsNotReady();
    return counter.seq;
}

/** Moves the counter past the highest stored number (after a clash). */
async function catchUp(): Promise<void> {
    await Counter.updateOne({ _id: KEY }, { $max: { seq: await maxSerial() } });
}

/**
 * Runs `create` with a new serial number, taking another one when the write
 * clashes with a stored number (the unique index). Other errors are thrown.
 */
export async function withNewSerial<T>(create: (serial: number) => Promise<T>): Promise<T> {
    for (let attempt = 1; ; attempt++) {
        const serial = await nextSerial();
        try {
            return await create(serial);
        } catch (err) {
            const clash = isDuplicateKeyError(err) && !!(err as { keyPattern?: Record<string, unknown> }).keyPattern?.serialNumber;
            if (!clash || attempt >= MAX_TRIES) throw err;
            await catchUp();
        }
    }
}

export interface NumberingPlan {
    dryRun: boolean;
    /** Work orders that have a number already (left as they are). */
    alreadyNumbered: number;
    /** Work orders numbered by this run (or that would be, in a dry run). */
    toNumber: number;
    first?: number;
    last?: number;
    /** Up to 1000, oldest first. */
    orders: { id: string; name?: string; createdAt?: Date; serialNumber: number }[];
    /** The real run: how many were written. */
    updated?: number;
}

const MAX_LISTED = 1000;

/**
 * Numbers the work orders that have no serial yet, by createdAt then _id
 * (oldest first; any without a date first), after the highest number already
 * given out. A dry run (the default) only reports. The real run pauses new
 * work orders while it writes (state "migrating"), then sets the counter to
 * the highest number and marks it ready. Running it again numbers only
 * work orders still without one, so it's safe to repeat.
 */
export async function numberExisting(apply: boolean): Promise<NumberingPlan> {
    // A run that fails part-way leaves "migrating": new work orders stay paused until a run finishes.
    if (apply) await Counter.findOneAndUpdate({ _id: KEY }, { $set: { state: "migrating" }, $max: { seq: FIRST_SERIAL - 1 } }, { upsert: true });
    const counter = await Counter.findById(KEY).lean<{ seq?: number }>();
    const start = Math.max(await maxSerial(), Number.isInteger(counter?.seq) ? (counter!.seq as number) : FIRST_SERIAL - 1) + 1;
    const unnumbered = await WorkOrder.find({ serialNumber: { $exists: false } }, { _id: 1, id: 1, name: 1, createdAt: 1 })
        .sort({ createdAt: 1, _id: 1 }).lean<{ _id: unknown; id: string; name?: string; createdAt?: Date }[]>();
    const alreadyNumbered = await WorkOrder.countDocuments({ serialNumber: { $exists: true } });
    const planned = unnumbered.map((wo, i) => ({ ...wo, serialNumber: start + i }));
    const plan: NumberingPlan = {
        dryRun: !apply,
        alreadyNumbered,
        toNumber: planned.length,
        ...(planned.length ? { first: start, last: start + planned.length - 1 } : {}),
        orders: planned.slice(0, MAX_LISTED).map(({ id, name, createdAt, serialNumber }) => ({ id, name, createdAt, serialNumber })),
    };
    if (!apply) return plan;
    // Each write re-checks that the work order still has no number; updatedAt stays.
    const result = planned.length
        ? await WorkOrder.bulkWrite(planned.map((wo) => ({
            updateOne: { filter: { _id: wo._id, serialNumber: { $exists: false } }, update: { $set: { serialNumber: wo.serialNumber } }, timestamps: false },
        })), { ordered: true })
        : { modifiedCount: 0 };
    await Counter.updateOne({ _id: KEY }, { $max: { seq: await maxSerial() }, $set: { state: "ready" } });
    return { ...plan, updated: result.modifiedCount ?? 0 };
}
